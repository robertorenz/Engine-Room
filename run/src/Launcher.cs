// Engine Room launcher: starts the local editor server (node server.mjs), opens the browser,
// and stays in the system tray. Quit from the tray icon stops the server.
// Build: run\build-launcher.cmd  (uses the C# compiler that ships with Windows / .NET Framework 4)
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net.Sockets;
using System.Threading;
using System.Windows.Forms;

[assembly: System.Reflection.AssemblyTitle("Engine Room")]
[assembly: System.Reflection.AssemblyProduct("Engine Room")]
[assembly: System.Reflection.AssemblyVersion("0.1.0.0")]

static class Launcher
{
    const int Port = 8642;
    static readonly string Url = "http://localhost:" + Port + "/";
    static Process server;
    static NotifyIcon tray;
    static string root, logPath;
    static StreamWriter log;

    [STAThread]
    static void Main()
    {
        Application.EnableVisualStyles();
        bool created;
        using (var mutex = new Mutex(true, "EngineRoom.Launcher", out created))
        {
            if (!created || PortOpen()) { OpenBrowser(); return; }   // already running

            string exeDir = AppDomain.CurrentDomain.BaseDirectory;
            root = FindRoot(exeDir);
            if (root == null) { Fail("Could not find server.mjs.\n\nKeep EngineRoom.exe in the \"run\" folder inside the Engine Room folder."); return; }
            string node = FindNode();
            if (node == null) { Fail("Node.js was not found.\n\nInstall Node.js 18 or newer from https://nodejs.org and start Engine Room again."); return; }

            logPath = Path.Combine(exeDir, "server.log");
            try { log = new StreamWriter(logPath, false) { AutoFlush = true }; } catch { log = null; }

            var psi = new ProcessStartInfo(node, "server.mjs")
            {
                WorkingDirectory = root,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
            };
            psi.EnvironmentVariables["PORT"] = Port.ToString();
            try { server = Process.Start(psi); }
            catch (Exception e) { Fail("Could not start the server:\n" + e.Message); return; }
            server.OutputDataReceived += (s, e) => Log(e.Data);
            server.ErrorDataReceived += (s, e) => Log(e.Data);
            server.BeginOutputReadLine();
            server.BeginErrorReadLine();
            server.EnableRaisingEvents = true;

            // wait for the server to accept connections (max 15 s)
            var sw = Stopwatch.StartNew();
            while (!PortOpen())
            {
                if (server.HasExited) { Fail("The server stopped while starting. See " + logPath); return; }
                if (sw.ElapsedMilliseconds > 15000) { Fail("The server did not start within 15 seconds. See " + logPath); Stop(); return; }
                Thread.Sleep(150);
            }

            SetupTray();
            server.Exited += (s, e) =>
            {
                if (tray == null) return;
                tray.ShowBalloonTip(4000, "Engine Room", "The editor server stopped. See server.log.", ToolTipIcon.Warning);
                Thread.Sleep(4000);
                Application.Exit();
            };
            OpenBrowser();
            tray.ShowBalloonTip(3000, "Engine Room is running", "The editor opened in your browser. Use this tray icon to reopen it or quit.", ToolTipIcon.Info);
            Application.Run();
            Stop();
        }
    }

    static void SetupTray()
    {
        var menu = new ContextMenuStrip();
        menu.Items.Add("Open editor", null, (s, e) => OpenBrowser()).Font = new Font(menu.Font, FontStyle.Bold);
        menu.Items.Add("Open projects folder", null, (s, e) => OpenPath(Path.Combine(root, "projects")));
        menu.Items.Add("Open built ROMs folder", null, (s, e) => OpenPath(Path.Combine(root, "build")));
        menu.Items.Add("Show server log", null, (s, e) => OpenPath(logPath));
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Quit Engine Room", null, (s, e) => { tray.Visible = false; Application.Exit(); });
        tray = new NotifyIcon
        {
            Icon = MakeIcon(),
            Text = "Engine Room - " + Url,
            ContextMenuStrip = menu,
            Visible = true,
        };
        tray.DoubleClick += (s, e) => OpenBrowser();
    }

    static void Stop()
    {
        if (tray != null) { tray.Visible = false; tray.Dispose(); tray = null; }
        try { if (server != null && !server.HasExited) { server.Kill(); server.WaitForExit(3000); } } catch { }
        if (log != null) { try { log.Dispose(); } catch { } }
    }

    static void Log(string line)
    {
        if (line == null || log == null) return;
        lock (log) { try { log.WriteLine(line); } catch { } }
    }

    static bool PortOpen()
    {
        try
        {
            using (var c = new TcpClient())
            {
                var r = c.BeginConnect("127.0.0.1", Port, null, null);
                bool ok = r.AsyncWaitHandle.WaitOne(250) && c.Connected;
                if (ok) c.EndConnect(r);
                return ok;
            }
        }
        catch { return false; }
    }

    static string FindRoot(string dir)
    {
        var d = new DirectoryInfo(dir);
        for (int i = 0; i < 4 && d != null; i++, d = d.Parent)
            if (File.Exists(Path.Combine(d.FullName, "server.mjs"))) return d.FullName;
        return null;
    }

    static string FindNode()
    {
        string path = Environment.GetEnvironmentVariable("PATH") ?? "";
        foreach (var p in path.Split(';'))
        {
            try { var f = Path.Combine(p.Trim().Trim('"'), "node.exe"); if (File.Exists(f)) return f; } catch { }
        }
        string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        foreach (var f in new[] { Path.Combine(pf, @"nodejs\node.exe"), @"C:\nvm4w\nodejs\node.exe", Path.Combine(local, @"Programs\nodejs\node.exe") })
            if (File.Exists(f)) return f;
        return null;
    }

    static void OpenBrowser() { try { Process.Start(new ProcessStartInfo(Url) { UseShellExecute = true }); } catch { } }

    static void OpenPath(string p)
    {
        try
        {
            if (!File.Exists(p) && !Directory.Exists(p)) Directory.CreateDirectory(p);
            Process.Start(new ProcessStartInfo(p) { UseShellExecute = true });
        }
        catch { }
    }

    static void Fail(string msg) { MessageBox.Show(msg, "Engine Room", MessageBoxButtons.OK, MessageBoxIcon.Error); }

    // teal rounded square with "PCE", drawn at runtime (no .ico file needed)
    static Icon MakeIcon()
    {
        var bmp = new Bitmap(32, 32);
        using (var g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
            using (var path = new GraphicsPath())
            {
                path.AddArc(0, 0, 10, 10, 180, 90); path.AddArc(21, 0, 10, 10, 270, 90);
                path.AddArc(21, 21, 10, 10, 0, 90); path.AddArc(0, 21, 10, 10, 90, 90);
                path.CloseFigure();
                using (var b = new LinearGradientBrush(new Point(0, 0), new Point(32, 32), Color.FromArgb(15, 118, 110), Color.FromArgb(20, 184, 166)))
                    g.FillPath(b, path);
            }
            using (var f = new Font("Arial", 9, FontStyle.Bold))
            {
                var sf = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center };
                g.DrawString("PCE", f, Brushes.White, new RectangleF(0, 0, 32, 32), sf);
            }
        }
        return Icon.FromHandle(bmp.GetHicon());
    }
}
