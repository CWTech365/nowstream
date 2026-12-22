// NowStream.exe: installs itself, unpacks the bundled server on first start, runs
// it, and shows it in a window. Written for the C# 5 compiler that ships with
// Windows, so a release needs no extra build tools.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

[assembly: AssemblyTitle("NowStream")]
[assembly: AssemblyProduct("NowStream")]

namespace NowStream
{
    static class Program
    {
        [DllImport("user32.dll")]
        static extern bool AllowSetForegroundWindow(int process);

        [STAThread]
        static int Main(string[] args)
        {
            var options = Options.Parse(args);
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            // The window's own files are unpacked with the server.
            AppDomain.CurrentDomain.AssemblyResolve += (sender, wanted) =>
            {
                var file = Path.Combine(new Server(options).Runtime, new AssemblyName(wanted.Name).Name + ".dll");
                return File.Exists(file) ? Assembly.LoadFrom(file) : null;
            };

            try
            {
                if (options.Uninstall)
                {
                    Setup.Uninstall(options);
                    return 0;
                }

                if (options.ShowWindow && Setup.Handle(options)) return 0;
            }
            catch (Exception e)
            {
                if (options.Quiet) Console.Error.WriteLine(e.Message);
                else MessageBox.Show(e.Message, "NowStream", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return 1;
            }

            bool first;

            using (new Mutex(true, options.MutexName, out first))
            {
                if (!first)
                {
                    // Already running: opening it again means "show me the TV".
                    if (options.ShowWindow) ShowRunning(options);
                    return 0;
                }

                using (var show = new EventWaitHandle(false, EventResetMode.AutoReset, options.MutexName + "-show"))
                {
                    var tray = new Tray(options, show);
                    Application.Run(tray);
                    return tray.ExitCode;
                }
            }
        }

        static void ShowRunning(Options options)
        {
            EventWaitHandle show;

            if (EventWaitHandle.TryOpenExisting(options.MutexName + "-show", out show))
            {
                AllowSetForegroundWindow(-1);
                show.Set();
                show.Dispose();
            }
            else
            {
                // Versions before 1.3 have no window.
                Server.OpenBrowser(options.Port);
            }
        }
    }

    class Options
    {
        static readonly string DefaultHome = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "NowStream");

        public int Port = 1560;
        public bool Share;
        public bool ShowWindow = true;
        public bool Uninstall;
        public bool Quiet;
        public string Home = DefaultHome;

        public string MutexName { get { return "Local\\NowStream-" + Port; } }

        public static Options Parse(string[] args)
        {
            var options = new Options();

            for (var i = 0; i < args.Length; i++)
            {
                if (args[i] == "--share") options.Share = true;
                else if (args[i] == "--no-browser") options.ShowWindow = false;
                else if (args[i] == "--uninstall") options.Uninstall = true;
                // Installs or removes without asking or opening anything.
                else if (args[i] == "--quiet") options.Quiet = true;
                else if (args[i] == "--port" && i + 1 < args.Length) int.TryParse(args[++i], out options.Port);
                else if (args[i] == "--home" && i + 1 < args.Length) options.Home = Path.GetFullPath(args[++i]);
            }

            return options;
        }

        /// <summary>What the installed copy must be told to use the same place.</summary>
        public string ForCopy()
        {
            return ((Home == DefaultHome ? "" : "--home \"" + Home + "\" ") + (Port == 1560 ? "" : "--port " + Port)).Trim();
        }
    }

    class Tray : ApplicationContext
    {
        readonly Options options;
        readonly Server server;
        readonly NotifyIcon icon;
        readonly ToolStripMenuItem share;
        readonly Control ui = new Control();
        readonly string shareFile;
        readonly System.Windows.Forms.Timer requests = new System.Windows.Forms.Timer { Interval = 500 };
        Window window;
        bool ready;
        bool quitting;
        bool useBrowser;
        public int ExitCode;

        public Tray(Options options, EventWaitHandle show)
        {
            this.options = options;
            server = new Server(options);
            shareFile = Path.Combine(options.Home, "share-on-home-network");
            options.Share = options.Share || File.Exists(shareFile);

            share = new ToolStripMenuItem("Share on home network") { Checked = options.Share };
            share.Click += delegate { ToggleSharing(); };

            var menu = new ContextMenuStrip();
            menu.Items.Add("Open NowStream", null, delegate { Open(); });
            menu.Items.Add("Open in my browser", null, delegate { Server.OpenBrowser(options.Port); });
            menu.Items.Add(share);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Quit", null, delegate { Quit(0); });

            icon = new NotifyIcon
            {
                Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath),
                Text = "NowStream",
                ContextMenuStrip = menu,
                Visible = true
            };
            icon.DoubleClick += delegate { Open(); };
            icon.BalloonTipClicked += delegate { Open(); };

            // Creating the handle lets background work reach this thread.
            var handle = ui.Handle;
            server.Stopped += message => ui.BeginInvoke((Action)(() => Fail(message)));
            ThreadPool.RegisterWaitForSingleObject(show, delegate { ui.BeginInvoke((Action)Open); }, null, -1, false);

            if (options.ShowWindow) Open();
            Start();

            requests.Tick += delegate { FollowRequest(); };
            requests.Start();
        }

        void Open()
        {
            if (quitting) return;

            if (useBrowser)
            {
                Server.OpenBrowser(options.Port);
                return;
            }

            if (window == null)
            {
                window = new Window(Path.Combine(options.Home, "window-place"));
                window.FormClosed += delegate { WindowClosed(); };
                window.Show();
                if (ready) OpenPage();
            }

            window.ComeForward();
        }

        async void OpenPage()
        {
            var opened = window;

            try
            {
                await opened.Open(server.Runtime, Path.Combine(options.Home, "window"), Server.Address(options.Port));
            }
            catch (Exception e)
            {
                // Closed while it was loading.
                if (window != opened) return;

                // A few Windows 10 computers do not have WebView2.
                Log("Using the browser, because the window did not open: " + e.Message);
                useBrowser = true;
                opened.Close();
                Open();
            }
        }

        /// <summary>Closing the window turns NowStream off, unless other devices may be using it.</summary>
        void WindowClosed()
        {
            window = null;
            if (quitting || useBrowser) return;

            if (options.Share) icon.ShowBalloonTip(10000, "NowStream is still on", "Your other devices can keep watching. To turn it off, right-click this icon and choose Quit.", ToolTipIcon.Info);
            else Quit(0);
        }

        /// <summary>The page leaves a note when someone uses its buttons.</summary>
        void FollowRequest()
        {
            string request;

            try
            {
                if (!File.Exists(server.ControlFile)) return;
                request = File.ReadAllText(server.ControlFile);
                File.Delete(server.ControlFile);
            }
            catch (IOException) { return; }
            catch (UnauthorizedAccessException) { return; }

            // The page is still waiting for its answer.
            Thread.Sleep(500);

            if (request == "quit") Quit(0);
            else if ((request == "share") != options.Share) ToggleSharing();
        }

        void Start()
        {
            var progress = new Progress<int>(percent => { if (window != null) window.ShowProgress(percent); });

            Task.Run(() =>
            {
                server.Prepare(progress);
                server.Start();
            }).ContinueWith(task =>
            {
                if (quitting) return;

                if (task.IsFaulted)
                {
                    Fail(task.Exception.GetBaseException().Message);
                    return;
                }

                if (!ready)
                {
                    ready = true;
                    if (window != null) OpenPage();
                }

                if (options.Share)
                {
                    var address = Server.HomeAddress();
                    icon.ShowBalloonTip(10000, "Sharing on your home network",
                        address == null
                            ? "This computer is not connected to a network."
                            : "On a phone, tablet or TV, open http://" + address + ":" + options.Port,
                        ToolTipIcon.Info);
                }
            }, TaskScheduler.FromCurrentSynchronizationContext());
        }

        void ToggleSharing()
        {
            options.Share = share.Checked = !share.Checked;

            if (options.Share) File.WriteAllText(shareFile, "");
            else File.Delete(shareFile);

            server.Stop();
            Start();
        }

        void Log(string message)
        {
            Directory.CreateDirectory(options.Home);
            File.AppendAllText(Path.Combine(options.Home, "launcher.log"), DateTime.Now.ToString("s") + " " + message + "\r\n");
        }

        void Fail(string message)
        {
            Log(message);
            if (options.ShowWindow) MessageBox.Show(message, "NowStream", MessageBoxButtons.OK, MessageBoxIcon.Error);
            Quit(1);
        }

        void Quit(int code)
        {
            if (quitting) return;
            quitting = true;
            requests.Stop();
            ExitCode = code;
            icon.Visible = false;
            if (window != null) window.Close();
            server.Stop();
            ExitThread();
        }
    }

    class Server
    {
        readonly Options options;
        readonly string app;
        readonly string data;
        readonly object gate = new object();
        readonly Queue<string> output = new Queue<string>();
        readonly IntPtr job = Job.Create();
        Process process;

        public event Action<string> Stopped;

        public Server(Options options)
        {
            this.options = options;
            app = Path.Combine(options.Home, "app-" + BuildInfo.Version);
            data = Path.Combine(options.Home, "data");
        }

        public string ControlFile { get { return Path.Combine(data, "control"); } }
        public string Runtime { get { return Path.Combine(app, "runtime"); } }
        string Site { get { return Path.Combine(app, "app"); } }

        public void Prepare(IProgress<int> progress)
        {
            foreach (var name in new[] { "app", "logs", "framework\\cache\\data", "framework\\sessions", "framework\\views" })
            {
                Directory.CreateDirectory(Path.Combine(data, "storage", name));
            }

            File.Delete(ControlFile);
            if (!Directory.Exists(app)) Unpack(progress);

            var database = Path.Combine(data, "nowstream.sqlite");
            if (!File.Exists(database)) File.WriteAllBytes(database, new byte[0]);

            File.WriteAllText(Path.Combine(Runtime, "php.ini"), string.Join("\r\n", new[]
            {
                "extension_dir=\"" + Path.Combine(Runtime, "ext") + "\"",
                "extension=curl", "extension=fileinfo", "extension=mbstring", "extension=openssl", "extension=pdo_sqlite",
                "curl.cainfo=\"" + Path.Combine(Site, "cacert.pem") + "\"",
                "openssl.cafile=\"" + Path.Combine(Site, "cacert.pem") + "\"",
                "memory_limit=512M", "output_buffering=0", "max_execution_time=300",
                "display_errors=0", "log_errors=1",
                "opcache.enable=1", "opcache.max_accelerated_files=20000"
            }));
        }

        /// <summary>
        /// Unpacks into a temporary folder and renames it at the end, so a start
        /// that was interrupted is never mistaken for a finished one. Several
        /// threads share the work because antivirus checks each new file.
        /// </summary>
        void Unpack(IProgress<int> progress)
        {
            var partial = app + ".partial";
            if (Directory.Exists(partial)) Directory.Delete(partial, true);
            Directory.CreateDirectory(partial);

            var files = new List<Tuple<string, int>>();

            foreach (var archive in new[] { "runtime.zip", "app.zip" })
            {
                using (var zip = Open(archive))
                {
                    for (var i = 0; i < zip.Entries.Count; i++) files.Add(Tuple.Create(archive, i));
                }
            }

            var root = Path.GetFullPath(partial) + Path.DirectorySeparatorChar;
            var next = -1;
            var workers = Enumerable.Range(0, 8).Select(_ => Task.Factory.StartNew(() =>
            {
                var open = new Dictionary<string, ZipArchive>();

                for (int i; (i = Interlocked.Increment(ref next)) < files.Count;)
                {
                    ZipArchive zip;
                    if (!open.TryGetValue(files[i].Item1, out zip)) open[files[i].Item1] = zip = Open(files[i].Item1);

                    var entry = zip.Entries[files[i].Item2];
                    var target = Path.GetFullPath(Path.Combine(root, entry.FullName));
                    if (!target.StartsWith(root, StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("Unexpected file name in the package.");

                    if (entry.FullName.EndsWith("/"))
                    {
                        Directory.CreateDirectory(target);
                        continue;
                    }

                    Directory.CreateDirectory(Path.GetDirectoryName(target));
                    entry.ExtractToFile(target, true);
                    if (i % 50 == 0) progress.Report(i * 100 / files.Count);
                }

                foreach (var zip in open.Values) zip.Dispose();
            }, TaskCreationOptions.LongRunning)).ToArray();
            Task.WaitAll(workers);

            for (var attempt = 1; ; attempt++)
            {
                try
                {
                    Directory.Move(partial, app);
                    break;
                }
                catch (IOException)
                {
                    // Antivirus can hold a new file open for a moment.
                    if (attempt == 20) throw;
                    Thread.Sleep(500);
                }
            }
        }

        static ZipArchive Open(string resource)
        {
            return new ZipArchive(Assembly.GetExecutingAssembly().GetManifestResourceStream(resource), ZipArchiveMode.Read);
        }

        public void Start()
        {
            if (!PortIsFree()) throw new Exception("Port " + options.Port + " is already in use by another program. Close it and start NowStream again.");

            Artisan("migrate --force");
            // Compiled up front: when two requests compile the same template at
            // once, Windows refuses one of them.
            Artisan("view:cache");

            var started = Launch("run --config \"" + Path.Combine(Site, "Caddyfile") + "\"");
            lock (gate) process = started;
            started.EnableRaisingEvents = true;
            started.Exited += delegate
            {
                bool unexpected;
                lock (gate) unexpected = process == started;
                if (unexpected && Stopped != null) Stopped("NowStream stopped unexpectedly.\n\n" + Output());
            };

            for (var attempt = 0; attempt < 120; attempt++)
            {
                if (started.HasExited) throw new Exception("NowStream could not start.\n\n" + Output());

                try
                {
                    using (WebRequest.Create("http://127.0.0.1:" + options.Port + "/up").GetResponse())
                    {
                        // Thousands of files, so nobody waits for it.
                        Task.Run((Action)RemoveOldVersions);
                        return;
                    }
                }
                catch (WebException)
                {
                    Thread.Sleep(250);
                }
            }

            throw new Exception("NowStream did not start in time.\n\n" + Output());
        }

        public void Stop()
        {
            Process running;

            lock (gate)
            {
                running = process;
                process = null;
            }

            if (running == null) return;

            try
            {
                running.Kill();
                running.WaitForExit(5000);
            }
            catch (InvalidOperationException) { }
        }

        void Artisan(string command)
        {
            using (var artisan = Launch("php-cli \"" + Path.Combine(Site, "artisan") + "\" " + command + " --no-interaction"))
            {
                if (!artisan.WaitForExit(120000) || artisan.ExitCode != 0)
                {
                    throw new Exception("NowStream could not prepare its files.\n\n" + Output());
                }
            }
        }

        Process Launch(string arguments)
        {
            var info = new ProcessStartInfo(Path.Combine(Runtime, "frankenphp.exe"), arguments)
            {
                WorkingDirectory = Site,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            var env = info.EnvironmentVariables;
            env["PHPRC"] = Runtime;
            env["APP_KEY"] = AppKey();
            env["APP_URL"] = "http://127.0.0.1:" + options.Port;
            env["DB_DATABASE"] = Path.Combine(data, "nowstream.sqlite");
            env["LARAVEL_STORAGE_PATH"] = Path.Combine(data, "storage");
            env["NOWSTREAM_APP"] = Site.Replace('\\', '/');
            env["NOWSTREAM_BIND"] = options.Share ? "0.0.0.0" : "127.0.0.1";
            env["NOWSTREAM_ADDRESS"] = HomeAddress() ?? "";
            env["NOWSTREAM_CONTROL"] = ControlFile;
            env["NOWSTREAM_PORT"] = options.Port.ToString();

            var started = new Process { StartInfo = info };
            DataReceivedEventHandler keep = (sender, line) =>
            {
                if (string.IsNullOrEmpty(line.Data)) return;

                lock (output)
                {
                    output.Enqueue(line.Data);
                    if (output.Count > 12) output.Dequeue();
                }
            };
            started.OutputDataReceived += keep;
            started.ErrorDataReceived += keep;
            started.Start();
            Job.Add(job, started);
            started.BeginOutputReadLine();
            started.BeginErrorReadLine();

            return started;
        }

        string Output()
        {
            Thread.Sleep(200);
            lock (output) return string.Join("\n", output);
        }

        /// <summary>Made on this computer; it signs the relay links and cookies.</summary>
        string AppKey()
        {
            var file = Path.Combine(data, "app.key");

            if (!File.Exists(file))
            {
                var key = new byte[32];
                using (var random = RandomNumberGenerator.Create()) random.GetBytes(key);
                File.WriteAllText(file, "base64:" + Convert.ToBase64String(key));
            }

            return File.ReadAllText(file).Trim();
        }

        bool PortIsFree()
        {
            var listener = new TcpListener(IPAddress.Loopback, options.Port);
            listener.ExclusiveAddressUse = true;

            try
            {
                listener.Start();
                return true;
            }
            catch (SocketException)
            {
                return false;
            }
            finally
            {
                listener.Stop();
            }
        }

        void RemoveOldVersions()
        {
            foreach (var folder in Directory.GetDirectories(options.Home, "app-*"))
            {
                if (string.Equals(folder, app, StringComparison.OrdinalIgnoreCase)) continue;

                try { Directory.Delete(folder, true); }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }

        public static string HomeAddress()
        {
            // The adapter with a gateway is the real one; virtual ones have none.
            return NetworkInterface.GetAllNetworkInterfaces()
                .Where(adapter => adapter.OperationalStatus == OperationalStatus.Up)
                .Select(adapter => adapter.GetIPProperties())
                .Where(properties => properties.GatewayAddresses.Any(gateway => gateway.Address.AddressFamily == AddressFamily.InterNetwork))
                .SelectMany(properties => properties.UnicastAddresses)
                .Select(address => address.Address)
                .Where(address => address.AddressFamily == AddressFamily.InterNetwork)
                .Select(address => address.ToString())
                .FirstOrDefault();
        }

        public static void OpenBrowser(int port)
        {
            OpenLink(Address(port));
        }

        public static string Address(int port)
        {
            return "http://127.0.0.1:" + port + "/";
        }

        /// <summary>Only web addresses: anything else could start a program.</summary>
        public static void OpenLink(string address)
        {
            Uri uri;
            if (!Uri.TryCreate(address, UriKind.Absolute, out uri) || (uri.Scheme != "http" && uri.Scheme != "https")) return;
            Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
        }
    }

    /// <summary>Ties the server to this program, so it cannot outlive a crash.</summary>
    static class Job
    {
        [StructLayout(LayoutKind.Sequential)]
        struct Limits
        {
            public long ProcessTime, JobTime;
            public uint Flags;
            public UIntPtr MinWorkingSet, MaxWorkingSet;
            public uint ActiveProcesses;
            public UIntPtr Affinity;
            public uint Priority, Scheduling;
            public ulong ReadCount, WriteCount, OtherCount, ReadBytes, WriteBytes, OtherBytes;
            public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
        }

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        static extern IntPtr CreateJobObject(IntPtr attributes, string name);

        [DllImport("kernel32.dll")]
        static extern bool SetInformationJobObject(IntPtr job, int type, ref Limits limits, int size);

        [DllImport("kernel32.dll")]
        static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);

        public static IntPtr Create()
        {
            var job = CreateJobObject(IntPtr.Zero, null);
            var limits = new Limits { Flags = 0x2000 }; // Kill on close.
            SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf(typeof(Limits)));
            return job;
        }

        public static void Add(IntPtr job, Process process)
        {
            AssignProcessToJobObject(job, process.Handle);
        }
    }
}
