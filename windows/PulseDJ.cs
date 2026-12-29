using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Pulse DJ")]
[assembly: AssemblyProduct("Pulse DJ")]
[assembly: AssemblyDescription("Pulse DJ | Smart Mix and Pro DJ")]
[assembly: AssemblyVersion("2.1.0.0")]
[assembly: AssemblyFileVersion("2.1.0.0")]

internal static class Program {
    [STAThread]
    private static void Main() {
        CoreWebView2Environment.SetLoaderDllFolderPath(AppDomain.CurrentDomain.BaseDirectory);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new PulseWindow());
    }
}

internal sealed class PulseWindow : Form {
    private const string Host = "mixer.pulsedj.example";
    private const string RuntimePage = "https://developer.microsoft.com/microsoft-edge/webview2/#download";
    private readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    private readonly WebView2 browser;
    private FormWindowState previous;
    private Rectangle restored;
    private bool fullScreen;

    public PulseWindow() {
        Text = "Pulse DJ";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(15, 14, 21);
        MinimumSize = new Size(580, 480);
        var area = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(1500, area.Width), Math.Min(960, area.Height));
        browser = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = BackColor };
        Controls.Add(browser);
        Shown += Initialize;
    }

    private void SetFullScreen(bool enabled) {
        if (fullScreen == enabled) return;
        fullScreen = enabled;
        if (enabled) {
            previous = WindowState;
            restored = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            var display = Screen.FromControl(this).Bounds;
            WindowState = FormWindowState.Normal;
            FormBorderStyle = FormBorderStyle.None;
            Bounds = display;
        } else {
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = restored;
            WindowState = previous;
        }
    }

    private void OpenExternal(string target) {
        try { Process.Start(new ProcessStartInfo(target) { UseShellExecute = true }); }
        catch (Exception) { MessageBox.Show(this, "Open this address in your browser.\n" + target, Text); }
    }

    private async void Initialize(object sender, EventArgs e) {
        try {
            var assets = Path.Combine(root, "app");
            if (!File.Exists(Path.Combine(assets, "index.html"))) {
                MessageBox.Show(this, "The mixer files are missing. Extract the entire ZIP into one folder or reinstall Pulse DJ.", Text);
                Close();
                return;
            }
            var profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PulseDJ", "Profile");
            Directory.CreateDirectory(profile);
            var env = await CoreWebView2Environment.CreateAsync(null, profile);
            if (IsDisposed) return;
            await browser.EnsureCoreWebView2Async(env);
            if (IsDisposed) return;
            browser.AllowExternalDrop = true;
            var core = browser.CoreWebView2;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsWebMessageEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsZoomControlEnabled = true;
            core.SetVirtualHostNameToFolderMapping(Host, assets, CoreWebView2HostResourceAccessKind.DenyCors);
            core.NavigationStarting += (s, args) => {
                Uri uri;
                args.Cancel = !Uri.TryCreate(args.Uri, UriKind.Absolute, out uri)
                    || uri.Scheme != Uri.UriSchemeHttps || uri.Host != Host
                    || !uri.IsDefaultPort || uri.AbsolutePath != "/index.html";
            };
            core.NewWindowRequested += (s, args) => {
                args.Handled = true;
                Uri uri;
                if (args.IsUserInitiated && Uri.TryCreate(args.Uri, UriKind.Absolute, out uri)
                    && uri.Scheme == Uri.UriSchemeHttps && uri.UserInfo.Length == 0 && uri.IsDefaultPort
                    && (uri.Host == "soundcloud.com" || uri.Host.EndsWith(".soundcloud.com", StringComparison.OrdinalIgnoreCase)))
                    OpenExternal(uri.AbsoluteUri);
            };
            core.ContainsFullScreenElementChanged += (s, args) => SetFullScreen(core.ContainsFullScreenElement);
            core.Navigate("https://" + Host + "/index.html");
            browser.Focus();
        } catch (WebView2RuntimeNotFoundException) {
            if (MessageBox.Show(this, "Pulse DJ needs Microsoft Edge WebView2 Runtime. Open Microsoft's download page for the Evergreen Runtime?", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
                OpenExternal(RuntimePage);
            Close();
        } catch (Exception ex) {
            if (!IsDisposed) {
                MessageBox.Show(this, "Pulse DJ could not start.\n" + ex.Message + "\nCheck that all app files are present and WebView2 is installed.", Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        }
    }
}
