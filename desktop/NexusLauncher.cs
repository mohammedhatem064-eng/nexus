using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Drawing;

class NexusLauncher : Form {
    Process server;
    string address;
    Label status;
    Button open;
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;

    [STAThread] static void Main() {
        Application.EnableVisualStyles();
        Application.Run(new NexusLauncher());
    }
    NexusLauncher() {
        Text = "NEXUS Workspace";
        ClientSize = new Size(420, 190);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(24, 28, 43);
        ForeColor = Color.White;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        var heading = new Label { Text = "NEXUS Workspace", Font = new Font("Segoe UI", 19, FontStyle.Bold), AutoSize = true, Location = new Point(20, 16) };
        status = new Label { Text = "جارٍ تشغيل مساحة العمل...", AutoSize = false, Size = new Size(380, 42), Location = new Point(22, 61) };
        open = new Button { Text = "فتح مساحة العمل", Enabled = false, Size = new Size(165, 36), Location = new Point(22, 121) };
        open.Click += (s, e) => OpenBrowser();
        var quit = new Button { Text = "إيقاف وإغلاق", Size = new Size(140, 36), Location = new Point(205, 121) };
        quit.Click += (s, e) => Close();
        Controls.AddRange(new Control[] { heading, status, open, quit });
        Shown += async (s, e) => await StartWorkspace();
        FormClosing += (s, e) => { if (server != null && !server.HasExited) server.Kill(); };
    }
    async Task StartWorkspace() {
        try {
            int port = 53189;
            var listener = new TcpListener(IPAddress.Loopback, port);
            try { listener.Start(); }
            catch { throw new Exception("NEXUS port 53189 is already in use."); }
            finally { listener.Stop(); }
            address = "http://127.0.0.1:" + port + "/";
            var runtime = Path.Combine(root, "runtime", "node.exe");
            if (!File.Exists(runtime)) throw new FileNotFoundException("Bundled runtime is missing.");
            var start = new ProcessStartInfo(runtime, "src/server.js");
            start.WorkingDirectory = root;
            start.UseShellExecute = false;
            start.CreateNoWindow = true;
            string temp = Path.Combine(root, "temp");
            Directory.CreateDirectory(temp);
            start.EnvironmentVariables["TEMP"] = temp;
            start.EnvironmentVariables["TMP"] = temp;
            start.EnvironmentVariables["PORT"] = port.ToString();
            start.EnvironmentVariables["NEXUS_DATABASE"] = Path.Combine(root, "data", "nexus.sqlite");
            server = Process.Start(start);
            for (int i = 0; i < 80; i++) {
                await Task.Delay(150);
                if (server.HasExited) throw new Exception("Workspace process exited.");
                try {
                    var request = WebRequest.Create(address);
                    request.Timeout = 500;
                    using (var response = await request.GetResponseAsync()) { }
                    status.Text = "مساحة العمل تعمل على هذا الكمبيوتر.";
                    open.Enabled = true;
                    OpenBrowser();
                    return;
                } catch (WebException) { }
            }
            throw new Exception("Workspace did not start in time.");
        } catch (Exception ex) { status.Text = "Could not start: " + ex.Message; }
    }
    void OpenBrowser() {
        try {
            string baseDir = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string edge = Path.Combine(baseDir, "Microsoft", "Edge", "Application", "msedge.exe");
            string chrome = Path.Combine(baseDir, "Google", "Chrome", "Application", "chrome.exe");
            string browser = File.Exists(edge) ? edge : chrome;
            if (!File.Exists(browser)) {
                status.Text = "يلزم Edge أو Chrome لفتح نافذة التطبيق.";
                return;
            }
            string profile = Path.Combine(root, "browser-profile");
            string temp = Path.Combine(root, "temp");
            Directory.CreateDirectory(profile);
            Directory.CreateDirectory(temp);
            var info = new ProcessStartInfo(browser, "--user-data-dir=\"" + profile + "\" --app=\"" + address + "\"");
            info.UseShellExecute = false;
            info.EnvironmentVariables["TEMP"] = temp;
            info.EnvironmentVariables["TMP"] = temp;
            Process.Start(info);
        } catch (Exception ex) { status.Text = "Could not open browser: " + ex.Message; }
    }
}