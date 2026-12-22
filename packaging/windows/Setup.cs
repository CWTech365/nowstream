// Installs, updates and removes NowStream for the person using the computer, so
// it never needs an administrator.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace NowStream
{
    static class Setup
    {
        const string RegistryKey = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\NowStream";

        static string StartMenu { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "NowStream.lnk"); } }
        static string Desktop { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "NowStream.lnk"); } }

        static string Installed(Options options) { return Path.Combine(options.Home, "NowStream.exe"); }

        /// <summary>
        /// Runs before anything else when a downloaded copy is opened. Returns
        /// true when it has done all there is to do.
        /// </summary>
        public static bool Handle(Options options)
        {
            var installed = Installed(options);
            if (SameFile(Application.ExecutablePath, installed)) return false;

            if (File.Exists(installed))
            {
                if (IsNewerThan(installed)) Install(options, false);
            }
            else if (options.Quiet)
            {
                Install(options, true);
            }
            else
            {
                using (var question = new Question(
                    "Install NowStream?",
                    "It gets its own place in the Start menu, and you can delete the file you downloaded. Any channels you already have are kept.",
                    "Put a shortcut on the desktop", true, "Install", "Open without installing"))
                {
                    var answer = question.ShowDialog();
                    if (answer == DialogResult.No) return false;
                    if (answer != DialogResult.Yes) return true;
                    Install(options, question.Ticked);
                }
            }

            if (!options.Quiet) Process.Start(new ProcessStartInfo(installed, options.ForCopy()) { UseShellExecute = false });
            return true;
        }

        static void Install(Options options, bool desktop)
        {
            StopRunning(options);
            Directory.CreateDirectory(options.Home);

            var installed = Installed(options);
            var partial = installed + ".new";

            using (var from = File.OpenRead(Application.ExecutablePath))
            using (var to = File.Create(partial)) from.CopyTo(to);

            Retry(() =>
            {
                File.Delete(installed);
                File.Move(partial, installed);
            });

            Shortcut.Create(StartMenu, installed, options.ForCopy());
            if (desktop) Shortcut.Create(Desktop, installed, options.ForCopy());

            using (var key = Registry.CurrentUser.CreateSubKey(RegistryKey))
            {
                var uninstall = "\"" + installed + "\" --uninstall " + options.ForCopy();
                key.SetValue("DisplayName", "NowStream");
                key.SetValue("DisplayVersion", BuildInfo.Version);
                key.SetValue("DisplayIcon", installed);
                key.SetValue("Publisher", "CWTech365");
                key.SetValue("URLInfoAbout", "https://github.com/CWTech365/nowstream");
                key.SetValue("InstallLocation", options.Home);
                key.SetValue("UninstallString", uninstall.Trim());
                key.SetValue("QuietUninstallString", (uninstall + " --quiet").Trim());
                key.SetValue("NoModify", 1);
                key.SetValue("NoRepair", 1);
            }
        }

        public static void Uninstall(Options options)
        {
            var everything = false;

            if (!options.Quiet)
            {
                using (var question = new Question(
                    "Remove NowStream?",
                    "Your channels, favourites and themes are kept in case you install it again, unless you tick the box.",
                    "Delete my channels, favourites and themes too", false, "Remove", "Cancel"))
                {
                    if (question.ShowDialog() != DialogResult.Yes) return;
                    everything = question.Ticked;
                }
            }

            StopRunning(options);
            File.Delete(StartMenu);
            File.Delete(Desktop);

            // Only what NowStream made: the folder could hold something else.
            foreach (var folder in Directory.GetDirectories(options.Home, "app-*")) Retry(() => Directory.Delete(folder, true));

            if (everything)
            {
                foreach (var name in new[] { "data", "window" })
                {
                    var folder = Path.Combine(options.Home, name);
                    if (Directory.Exists(folder)) Retry(() => Directory.Delete(folder, true));
                }

                foreach (var name in new[] { "share-on-home-network", "window-place", "launcher.log" }) File.Delete(Path.Combine(options.Home, name));
            }

            Registry.CurrentUser.DeleteSubKey(RegistryKey, false);
            if (!options.Quiet) MessageBox.Show("NowStream has been removed.", "NowStream", MessageBoxButtons.OK, MessageBoxIcon.Information);

            // A program cannot delete itself while it runs, so this waits for it
            // to end. The folder only goes if nothing is left in it.
            Process.Start(new ProcessStartInfo("cmd.exe", "/d /c \"ping -n 3 127.0.0.1 >nul & del /f /q \"" + Installed(options) + "\" & rd \"" + options.Home + "\"\"")
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                WorkingDirectory = Path.GetTempPath()
            });
        }

        /// <summary>Asks a copy that is running to turn itself off, as its power button does.</summary>
        static void StopRunning(Options options)
        {
            if (!IsRunning(options)) return;

            File.WriteAllText(Path.Combine(options.Home, "data", "control"), "quit");

            for (var attempt = 0; attempt < 80; attempt++)
            {
                if (!IsRunning(options)) return;
                Thread.Sleep(250);
            }

            throw new Exception("NowStream is still open. Right-click its icon near the clock, choose Quit, and try again.");
        }

        static bool IsRunning(Options options)
        {
            Mutex running;
            if (!Mutex.TryOpenExisting(options.MutexName, out running)) return false;
            running.Dispose();
            return true;
        }

        static bool IsNewerThan(string installed)
        {
            var other = FileVersionInfo.GetVersionInfo(installed);
            var mine = FileVersionInfo.GetVersionInfo(Application.ExecutablePath);
            Version theirs;
            if (!Version.TryParse(other.FileVersion, out theirs)) return true;

            var order = Version.Parse(mine.FileVersion).CompareTo(theirs);
            // Test builds share a number and differ in what follows it.
            return order > 0 || (order == 0 && mine.ProductVersion != other.ProductVersion);
        }

        static bool SameFile(string one, string other)
        {
            return string.Equals(Path.GetFullPath(one), Path.GetFullPath(other), StringComparison.OrdinalIgnoreCase);
        }

        /// <summary>Antivirus, or a program that is just closing, can hold a file for a moment.</summary>
        static void Retry(Action action)
        {
            for (var attempt = 1; ; attempt++)
            {
                try
                {
                    action();
                    return;
                }
                catch (Exception e)
                {
                    if (!(e is IOException || e is UnauthorizedAccessException) || attempt == 20) throw;
                    Thread.Sleep(500);
                }
            }
        }
    }

    /// <summary>A question with a box to tick and two answers.</summary>
    class Question : Form
    {
        readonly CheckBox box;

        public bool Ticked { get { return box.Checked; } }

        public Question(string title, string text, string tick, bool ticked, string yes, string no)
        {
            SuspendLayout();
            Text = "NowStream";
            Font = new Font("Segoe UI", 9.75f);
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            BackColor = SystemColors.Window;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = MinimizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(460, 222);

            box = new CheckBox { Text = tick, Checked = ticked, AutoSize = true, Location = new Point(88, 122) };
            var accept = new Button { Text = yes, DialogResult = DialogResult.Yes, Size = new Size(110, 32), Location = new Point(334, 176) };
            var decline = new Button { Text = no, DialogResult = no == "Cancel" ? DialogResult.Cancel : DialogResult.No, Size = new Size(180, 32), Location = new Point(144, 176) };

            Controls.Add(new PictureBox { Image = new Icon(Icon, 48, 48).ToBitmap(), SizeMode = PictureBoxSizeMode.Zoom, Size = new Size(48, 48), Location = new Point(24, 24) });
            Controls.Add(new Label { Text = title, Font = new Font("Segoe UI Semibold", 14f), AutoSize = true, Location = new Point(84, 20) });
            Controls.Add(new Label { Text = text, Size = new Size(348, 62), Location = new Point(86, 54) });
            Controls.Add(box);
            Controls.Add(accept);
            Controls.Add(decline);
            AcceptButton = accept;
            if (decline.DialogResult == DialogResult.Cancel) CancelButton = decline;

            // Last, so it enlarges everything above on a high-resolution screen.
            AutoScaleDimensions = new SizeF(96, 96);
            AutoScaleMode = AutoScaleMode.Dpi;
            ResumeLayout(false);
            PerformLayout();
        }
    }

    static class Shortcut
    {
        [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
        class ShellLink { }

        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214F9-0000-0000-C000-000000000046")]
        interface IShellLink
        {
            void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder file, int length, IntPtr data, uint flags);
            void GetIDList(out IntPtr list);
            void SetIDList(IntPtr list);
            void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder text, int length);
            void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string text);
            void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder folder, int length);
            void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string folder);
            void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder arguments, int length);
            void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string arguments);
            void GetHotkey(out short key);
            void SetHotkey(short key);
            void GetShowCmd(out int command);
            void SetShowCmd(int command);
            void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder icon, int length, out int index);
            void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string icon, int index);
            void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string path, uint reserved);
            void Resolve(IntPtr window, uint flags);
            void SetPath([MarshalAs(UnmanagedType.LPWStr)] string file);
        }

        public static void Create(string file, string target, string arguments)
        {
            var link = (IShellLink)new ShellLink();
            link.SetPath(target);
            link.SetArguments(arguments);
            link.SetWorkingDirectory(Path.GetDirectoryName(target));
            link.SetDescription("Watch live TV");
            ((IPersistFile)link).Save(file, true);
            Marshal.FinalReleaseComObject(link);
        }
    }
}
