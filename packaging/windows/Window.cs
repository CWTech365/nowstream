// The NowStream window. It shows the page with WebView2, the copy of Microsoft
// Edge that comes with Windows for apps to use.
using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace NowStream
{
    class Window : Form
    {
        public static readonly Color Dark = Color.FromArgb(4, 26, 58);

        readonly string placeFile;
        readonly Label message = new Label
        {
            Text = "Starting NowStream\u2026",
            Font = new Font("Segoe UI", 12f),
            ForeColor = Color.White,
            TextAlign = ContentAlignment.BottomCenter,
            Dock = DockStyle.Fill
        };
        readonly ProgressBar bar = new ProgressBar { Width = 320, Height = 8, Anchor = AnchorStyles.Top, Margin = new Padding(0, 20, 0, 0), Visible = false };
        readonly TableLayoutPanel cover = new TableLayoutPanel { Dock = DockStyle.Fill, RowCount = 2, ColumnCount = 1 };
        FormWindowState before;
        bool fullScreen;

        [DllImport("user32.dll")]
        static extern bool ShowWindow(IntPtr window, int command);

        public Window(string placeFile)
        {
            this.placeFile = placeFile;
            Text = "NowStream";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            BackColor = Dark;
            MinimumSize = new Size(420, 480);
            StartPosition = FormStartPosition.CenterScreen;
            var screen = Screen.PrimaryScreen.WorkingArea;
            Size = new Size(screen.Width * 3 / 4, screen.Height * 4 / 5);
            RestorePlace();

            cover.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            cover.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            cover.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            cover.Controls.Add(message, 0, 0);
            cover.Controls.Add(bar, 0, 1);
            Controls.Add(cover);
        }

        public void ShowProgress(int percent)
        {
            message.Text = "Setting up NowStream. This only happens once per version.";
            bar.Visible = true;
            bar.Value = Math.Min(100, percent);
        }

        /// <summary>
        /// The page lives in its own class because the files it needs are not
        /// there until the first start has unpacked them.
        /// </summary>
        [MethodImpl(MethodImplOptions.NoInlining)]
        public Task Open(string runtime, string profile, string address)
        {
            return Page.Open(this, runtime, profile, address);
        }

        public void Uncover()
        {
            cover.Visible = false;
        }

        public void ComeForward()
        {
            if (WindowState == FormWindowState.Minimized) ShowWindow(Handle, 9); // Back to the size it had.
            Activate();
        }

        public void SetFullScreen(bool on)
        {
            if (on == fullScreen) return;

            if (on)
            {
                SavePlace();
                before = WindowState;
                fullScreen = true;
                // A window that is already maximised would leave the taskbar showing.
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Maximized;
            }
            else
            {
                fullScreen = false;
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.Sizable;
                WindowState = before;
            }
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (!fullScreen) SavePlace();
            base.OnFormClosing(e);
        }

        void SavePlace()
        {
            var place = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;

            try
            {
                File.WriteAllText(placeFile, string.Join(",", place.X, place.Y, place.Width, place.Height, WindowState == FormWindowState.Maximized ? 1 : 0));
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }

        void RestorePlace()
        {
            try
            {
                var saved = File.ReadAllText(placeFile).Split(',').Select(int.Parse).ToArray();
                var place = new Rectangle(saved[0], saved[1], saved[2], saved[3]);

                // The screen it was on may have been unplugged.
                if (!Screen.AllScreens.Any(other => other.WorkingArea.Contains(place.X + place.Width / 2, place.Y + 10))) return;

                StartPosition = FormStartPosition.Manual;
                Bounds = place;
                if (saved[4] == 1) WindowState = FormWindowState.Maximized;
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
            catch (FormatException) { }
            catch (OverflowException) { }
            catch (IndexOutOfRangeException) { }
        }
    }

    static class Page
    {
        static bool prepared;

        public static async Task Open(Window window, string runtime, string profile, string address)
        {
            // Refused the second time, when the window is opened again.
            if (!prepared) CoreWebView2Environment.SetLoaderDllFolderPath(runtime);
            prepared = true;

            var environment = await CoreWebView2Environment.CreateAsync(null, profile, new CoreWebView2EnvironmentOptions(
                // Starts the last channel with sound, as a television would.
                "--autoplay-policy=no-user-gesture-required --disk-cache-size=104857600"));
            if (window.IsDisposed) return;

            var view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Window.Dark };
            window.Controls.Add(view);
            await view.EnsureCoreWebView2Async(environment);

            var core = view.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.ContainsFullScreenElementChanged += delegate { window.SetFullScreen(core.ContainsFullScreenElement); };
            core.DocumentTitleChanged += delegate { window.Text = core.DocumentTitle; };
            core.NavigationCompleted += delegate { window.Uncover(); view.Focus(); };
            core.NewWindowRequested += (sender, e) => { e.Handled = true; Server.OpenLink(e.Uri); };
            core.NavigationStarting += (sender, e) =>
            {
                if (e.Uri.StartsWith(address, StringComparison.OrdinalIgnoreCase)) return;
                e.Cancel = true;
                Server.OpenLink(e.Uri);
            };
            core.ProcessFailed += (sender, e) =>
            {
                if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) core.Reload();
                else if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited) window.Close();
            };
            core.Navigate(address);
        }
    }
}
