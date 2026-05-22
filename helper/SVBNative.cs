/**
 * SVBNative.cs — SVBony Camera SDK Helper
 * Uses SVBCameraSDK.dll directly with a full Win32 message loop via Application.Run
 *
 * Build: "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
 *   /r:System.Windows.Forms.dll
 *   /target:exe /out:SVBNative.exe SVBNative.cs
 *
 * Protocol (stdin -> stdout JSON lines):
 *   stdin:  "list" | "open:<id>" | "set:<key>=<val>" | "frame" | "close" | "quit"
 *   stdout: {"type":"ready"} | {"type":"cameras","list":[...]} |
 *           {"type":"opened","id":N,"width":W,"height":H,"color":B} |
 *           {"type":"frame","width":W,"height":H,"data":"<base64 raw mono/rgb>"} |
 *           {"type":"error","msg":"..."} | {"type":"closed"}
 */
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

class Program {

    // ── SVBCameraSDK P/Invoke ────────────────────────────────────────────────

    const string DLL = "SVBCameraSDK.dll";

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern int SVBGetNumOfConnectedCameras();

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    struct SVB_CAMERA_INFO {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string FriendlyName;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string CameraSN;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string PortType;
        public uint DeviceID;
        public int  CameraID;
    }

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern int SVBGetCameraInfo(ref SVB_CAMERA_INFO info, int index);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern int SVBGetCameraProperty(int camId, IntPtr prop);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern int SVBOpenCamera(int camId);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern int SVBCloseCamera(int camId);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern int SVBSetOutputImageType(int camId, int imgType);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern int SVBSetROIFormat(int camId, int startX, int startY, int width, int height, int bin);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern int SVBSetCameraMode(int camId, int mode);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern int SVBStartVideoCapture(int camId);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern int SVBStopVideoCapture(int camId);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern int SVBGetVideoData(int camId, IntPtr buf, int bufSize, int waitMs);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern int SVBSetControlValue(int camId, int controlType, int value, int isAuto);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern int SVBGetNumOfControls(int camId, out int num);

    [DllImport(DLL, CallingConvention = CallingConvention.Cdecl)]
    static extern IntPtr SVBGetSDKVersion();

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern bool SetDllDirectory(string path);

    // ── Win32 device notification ───────────────────────────────────────────
    [StructLayout(LayoutKind.Sequential)]
    struct DEV_BROADCAST_DEVICEINTERFACE {
        public int  dbcc_size;
        public int  dbcc_devicetype;
        public int  dbcc_reserved;
        public Guid dbcc_classguid;
        public char dbcc_name;
    }

    const int DBT_DEVTYP_DEVICEINTERFACE = 5;
    const int DEVICE_NOTIFY_WINDOW_HANDLE = 0;
    const int WM_DEVICECHANGE = 0x0219;

    [DllImport("user32.dll", SetLastError = true)]
    static extern IntPtr RegisterDeviceNotification(IntPtr hRecipient, ref DEV_BROADCAST_DEVICEINTERFACE NotificationFilter, int Flags);

    [DllImport("user32.dll", SetLastError = true)]
    static extern bool PostMessage(IntPtr hWnd, int Msg, IntPtr wParam, IntPtr lParam);

    static Form _form; // keep a reference for device notification

    // ── State ────────────────────────────────────────────────────────────────

    static int _camId = -1;
    static int _width = 0, _height = 0;
    static bool _isColor = false;
    static bool _capturing = false;
    static IntPtr _frameBuf = IntPtr.Zero;
    static int _frameBufSize = 0;

    // Image type constants (from SDK header)
    const int SVB_IMG_RAW8  = 0;
    const int SVB_IMG_RGB24 = 10;

    // Control type constants
    const int SVB_GAIN     = 0;
    const int SVB_EXPOSURE = 1;

    // ── JSON helpers ─────────────────────────────────────────────────────────

    static void Out(string json) {
        Console.OutputEncoding = Encoding.UTF8;
        Console.WriteLine(json);
        Console.Out.Flush();
    }

    static string J(string s) {
        if (s == null) return "";
        return s.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", "").Replace("\n", " ");
    }

    // ── Commands ─────────────────────────────────────────────────────────────

    static void CmdList() {
        int n = SVBGetNumOfConnectedCameras();
        var sb = new StringBuilder("[");
        for (int i = 0; i < n; i++) {
            var info = new SVB_CAMERA_INFO();
            if (SVBGetCameraInfo(ref info, i) == 0) {
                if (i > 0) sb.Append(",");
                sb.Append("{\"id\":").Append(info.CameraID)
                  .Append(",\"name\":\"").Append(J(info.FriendlyName))
                  .Append("\",\"sn\":\"").Append(J(info.CameraSN))
                  .Append("\"}");
            }
        }
        sb.Append("]");
        Out("{\"type\":\"cameras\",\"list\":" + sb + "}");
    }

    static void CmdOpen(int camId) {
        if (_camId >= 0) CmdClose();

        // Re-enumerate to refresh the SDK's internal camera table right before opening
        int freshCount = SVBGetNumOfConnectedCameras();
        Console.Error.WriteLine("[DBG] Pre-open re-enum count=" + freshCount);

        // Also try finding the camera index from info to get the freshest ID
        int freshId = camId;
        for (int i = 0; i < freshCount; i++) {
            var inf2 = new SVB_CAMERA_INFO();
            if (SVBGetCameraInfo(ref inf2, i) == 0) {
                Console.Error.WriteLine("[DBG] Camera[" + i + "] id=" + inf2.CameraID + " name=" + inf2.FriendlyName);
                freshId = inf2.CameraID;
            }
        }
        Console.Error.WriteLine("[DBG] Will open freshId=" + freshId + " (requested=" + camId + ")");

        int ret = SVBOpenCamera(freshId);
        Console.Error.WriteLine("[DBG] SVBOpenCamera(" + freshId + ") = " + ret + " WinErr=" + Marshal.GetLastWin32Error());
        if (ret != 0) {
            Out("{\"type\":\"error\",\"msg\":\"SVBOpenCamera(" + camId + ") failed: " + ret + " WinErr:" + Marshal.GetLastWin32Error() + "\"}");
            return;
        }


        _camId   = camId;

        // SVB_CAMERA_PROPERTY layout (all ints, 4 bytes each):
        // [0]  MaxHeight
        // [4]  MaxWidth
        // [8]  IsColorCam
        // [12] BayerPattern
        // [16] SupportedBins[16]  = 64 bytes
        // [80] SupportedVideoFormat[8] = 32 bytes
        // [112] MaxBitDepth
        // [116] IsTriggerCam
        // Total: 120 bytes → allocate 256 to be safe
        IntPtr propBuf = Marshal.AllocHGlobal(256);
        for (int i = 0; i < 256; i++) Marshal.WriteByte(propBuf, i, 0);
        ret = SVBGetCameraProperty(camId, propBuf);
        if (ret != 0) {
            Marshal.FreeHGlobal(propBuf);
            Out("{\"type\":\"error\",\"msg\":\"SVBGetCameraProperty failed: " + ret + "\"}");
            SVBCloseCamera(camId);
            return;
        }

        _width   = Marshal.ReadInt32(propBuf, 4);
        _height  = Marshal.ReadInt32(propBuf, 0);
        _isColor = Marshal.ReadInt32(propBuf, 8) != 0;
        Marshal.FreeHGlobal(propBuf);


        // Configure: RAW8 (mono) or RGB24 (color), full frame, bin1, normal mode
        int imgType = _isColor ? SVB_IMG_RGB24 : SVB_IMG_RAW8;
        SVBSetOutputImageType(_camId, imgType);
        SVBSetROIFormat(_camId, 0, 0, _width, _height, 1);
        SVBSetCameraMode(_camId, 0); // SVB_MODE_NORMAL

        // Allocate frame buffer
        int bpp = _isColor ? 3 : 1;
        _frameBufSize = _width * _height * bpp;
        _frameBuf = Marshal.AllocHGlobal(_frameBufSize);

        // Start capture
        ret = SVBStartVideoCapture(_camId);
        _capturing = ret == 0;

        Out("{\"type\":\"opened\",\"id\":" + _camId +
            ",\"width\":" + _width +
            ",\"height\":" + _height +
            ",\"color\":" + (_isColor ? "true" : "false") +
            ",\"imgType\":" + imgType +
            ",\"captureStarted\":" + (_capturing ? "true" : "false") + "}");
    }

    static void CmdFrame() {
        if (_camId < 0 || !_capturing) {
            Out("{\"type\":\"error\",\"msg\":\"Camera not open or not capturing\"}");
            return;
        }

        int ret = SVBGetVideoData(_camId, _frameBuf, _frameBufSize, 3000);
        if (ret != 0) {
            Out("{\"type\":\"noframe\",\"err\":" + ret + "}");
            return;
        }

        byte[] raw = new byte[_frameBufSize];
        Marshal.Copy(_frameBuf, raw, 0, _frameBufSize);
        string b64 = Convert.ToBase64String(raw);

        Out("{\"type\":\"frame\",\"width\":" + _width +
            ",\"height\":" + _height +
            ",\"color\":" + (_isColor ? "true" : "false") +
            ",\"data\":\"" + b64 + "\"}");
    }

    static void CmdSet(string key, string val) {
        if (_camId < 0) { Out("{\"type\":\"error\",\"msg\":\"Camera not open\"}"); return; }
        int value;
        if (!int.TryParse(val, out value)) { Out("{\"type\":\"error\",\"msg\":\"Invalid value: " + val + "\"}"); return; }

        int controlType = -1;
        switch (key.ToLower()) {
            case "gain":     controlType = SVB_GAIN;     break;
            case "exposure": controlType = SVB_EXPOSURE; break;
        }
        if (controlType < 0) { Out("{\"type\":\"error\",\"msg\":\"Unknown control: " + key + "\"}"); return; }

        int ret = SVBSetControlValue(_camId, controlType, value, 0); // 0 = manual
        Out("{\"type\":\"set\",\"key\":\"" + key + "\",\"value\":" + value + ",\"ret\":" + ret + "}");
    }

    static void CmdClose() {
        if (_camId < 0) return;
        if (_capturing) { SVBStopVideoCapture(_camId); _capturing = false; }
        SVBCloseCamera(_camId);
        if (_frameBuf != IntPtr.Zero) { Marshal.FreeHGlobal(_frameBuf); _frameBuf = IntPtr.Zero; }
        _camId = -1;
        Out("{\"type\":\"closed\"}");
    }

    // ── Main ─────────────────────────────────────────────────────────────────

    [STAThread]
    static void Main(string[] args) {
        // Set DLL search path to exe directory so SVBCameraSDK.dll is found
        string exeDir = Path.GetDirectoryName(System.Reflection.Assembly.GetExecutingAssembly().Location);
        SetDllDirectory(exeDir);

        // Create a hidden window to give this process a real HWND + message loop
        // The Form is never shown; it just provides the Win32 message pump
        var form = new Form();
        form.WindowState  = FormWindowState.Minimized;
        form.ShowInTaskbar = false;
        form.Opacity = 0;

        // Print sdk version and ready signal
        string sdk = "";
        try { sdk = Marshal.PtrToStringAnsi(SVBGetSDKVersion()); } catch {}
        Out("{\"type\":\"ready\",\"sdk\":\"" + J(sdk) + "\"}");

        // Initial camera list
        CmdList();

        // Force the window handle to be created NOW before starting the reader thread
        var handle = form.Handle;

        // Use a ManualResetEvent to block stdin reading until the message loop is truly running
        var ready = new System.Threading.ManualResetEvent(false);
        EventHandler idleHandler = null;
        idleHandler = (s, e) => {
            Application.Idle -= idleHandler;
            ready.Set();
        };
        Application.Idle += idleHandler;

        // Start stdin reader thread — waits for the loop to be ready before dispatching
        Thread t = new Thread(() => {
            ready.WaitOne(); // wait until Application.Run has processed at least one idle cycle
            string line;
            while ((line = Console.ReadLine()) != null) {
                line = line.Trim();
                if (line == "") continue;
                bool isQuit = line == "quit";
                // Invoke (synchronous) so we wait for the command to finish before reading next
                form.Invoke(new Action(() => {
                    try { HandleCmd(line); }
                    catch (Exception ex) { Out("{\"type\":\"error\",\"msg\":\"" + J(ex.Message) + "\"}"); }
                }));
                if (isQuit) break;
            }
        });
        t.IsBackground = true;
        t.Start();

        // This starts the Win32 message loop — crucial for RegisterDeviceNotification
        Application.Run(form);
    }

    // Must be called on the UI thread (inside BeginInvoke)
    static void HandleCmd(string line) {
        if (line == "list") {
            CmdList();
        } else if (line.StartsWith("open:")) {
            int id;
            if (int.TryParse(line.Substring(5), out id)) CmdOpen(id);
            else Out("{\"type\":\"error\",\"msg\":\"Invalid camera id: " + line.Substring(5) + "\"}");
        } else if (line.StartsWith("set:")) {
            string kv = line.Substring(4);
            int eq = kv.IndexOf('=');
            if (eq > 0) CmdSet(kv.Substring(0, eq), kv.Substring(eq + 1));
        } else if (line == "frame") {
            CmdFrame();
        } else if (line == "close") {
            CmdClose();
        } else if (line == "quit") {
            CmdClose();
            Application.Exit();
        }
    }
}
