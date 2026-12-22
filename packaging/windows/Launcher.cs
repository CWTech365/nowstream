// NowStream.exe: unpacks the bundled server on first start, runs it, and sits in
// the system tray. Written for the C# 5 compiler that ships with Windows, so a
// release needs no extra build tools.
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
        [STAThread]
        static int Main(string[] args)
        {
            var options = Options.Parse(args);
            Application.EnableVisualStyles();

            bool first;

            using (new Mutex(true, "Local\\NowStream-" + options.Port, out first))
            {
                if (!first)
                {
                    // Already running: a second double-click means "show me the TV".
                    if (options.OpenBrowser) Server.OpenBrowser(options.Port);
                    return 0;
                }

                var tray = new Tray(options);
                Application.Run(tray);
                return tray.ExitCode;
            }
        }
    }

    class Options
    {
        public int Port = 1560;
        public bool Share;
        public bool OpenBrowser = true;
        public string Home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "NowStream");

        public static Options Parse(string[] args)
        {
            var options = new Options();

            for (var i = 0; i < args.Length; i++)
            {
                if (args[i] == "--share") options.Share = true;
                else if (args[i] == "--no-browser") options.OpenBrowser = false;
                else if (args[i] == "--port" && i + 1 < args.Length) int.TryParse(args[++i], out options.Port);
                else if (args[i] == "--home" && i + 1 < args.Length) options.Home = Path.GetFullPath(args[++i]);
            }

            return options;
        }
    }

    class Tray : ApplicationContext
    {
        readonly Options options;
        readonly Server server;
        readonly NotifyIcon icon;
        readonly ToolStripMenuItem share;
        readonly Splash splash = new Splash();
        readonly string shareFile;
        readonly System.Windows.Forms.Timer requests = new System.Windows.Forms.Timer { Interval = 500 };
        public int ExitCode;

        public Tray(Options options)
        {
            this.options = options;
            server = new Server(options);
            shareFile = Path.Combine(options.Home, "share-on-home-network");
            options.Share = options.Share || File.Exists(shareFile);

            share = new ToolStripMenuItem("Share on home network") { Checked = options.Share };
            share.Click += delegate { ToggleSharing(); };

            var menu = new ContextMenuStrip();
            menu.Items.Add("Open NowStream", null, delegate { Server.OpenBrowser(options.Port); });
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
            icon.DoubleClick += delegate { Server.OpenBrowser(options.Port); };
            icon.BalloonTipClicked += delegate { Server.OpenBrowser(options.Port); };

            server.Stopped += message => splash.BeginInvoke((Action)(() => Fail(message)));

            // Creating the handle lets background work reach this thread.
            var handle = splash.Handle;
            Start(true);

            requests.Tick += delegate { FollowRequest(); };
            requests.Start();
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

        void Start(bool firstTime)
        {
            var progress = new Progress<int>(splash.Show);

            Task.Run(() =>
            {
                server.Prepare(progress);
                server.Start();
            }).ContinueWith(task =>
            {
                splash.Hide();

                if (task.IsFaulted)
                {
                    Fail(task.Exception.GetBaseException().Message);
                }
                else if (firstTime && options.OpenBrowser)
                {
                    Server.OpenBrowser(options.Port);
                }

                if (!task.IsFaulted && options.Share)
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
            Start(false);
        }

        void Fail(string message)
        {
            Directory.CreateDirectory(options.Home);
            File.AppendAllText(Path.Combine(options.Home, "launcher.log"), DateTime.Now.ToString("s") + " " + message + "\r\n");

            if (options.OpenBrowser)
            {
                MessageBox.Show(message, "NowStream", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }

            Quit(1);
        }

        void Quit(int code)
        {
            requests.Stop();
            ExitCode = code;
            icon.Visible = false;
            server.Stop();
            ExitThread();
        }
    }

    class Splash : Form
    {
        readonly ProgressBar bar = new ProgressBar { Dock = DockStyle.Bottom, Height = 14 };

        public Splash()
        {
            Text = "NowStream";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            StartPosition = FormStartPosition.CenterScreen;
            ControlBox = false;
            ClientSize = new Size(360, 90);
            Padding = new Padding(20);
            Controls.Add(new Label
            {
                Text = "Setting up NowStream. This only happens once per version.",
                Font = new Font("Segoe UI", 9.5f),
                Dock = DockStyle.Fill
            });
            Controls.Add(bar);
        }

        public void Show(int percent)
        {
            bar.Value = Math.Min(100, percent);
            if (!Visible) Show();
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
        string Runtime { get { return Path.Combine(app, "runtime"); } }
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
                        RemoveOldVersions();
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
            Process.Start(new ProcessStartInfo("http://127.0.0.1:" + port + "/") { UseShellExecute = true });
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
