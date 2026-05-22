using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Threading;

class Program {
    [DllImport("..\\resources\\SVBCameraSDK.dll", CallingConvention = CallingConvention.Cdecl)]
    public static extern int SVBGetNumOfConnectedCameras();

    [DllImport("..\\resources\\SVBCameraSDK.dll", CallingConvention = CallingConvention.Cdecl)]
    public static extern int SVBGetCameraInfo(IntPtr pInfo, int index);

    [DllImport("..\\resources\\SVBCameraSDK.dll", CallingConvention = CallingConvention.Cdecl)]
    public static extern int SVBOpenCamera(int id);

    [STAThread]
    static void Main() {
        Form f = new Form();
        f.Text = "SVB_Test";
        f.Show();
        Application.DoEvents(); // Force message loop to process

        try {
            int n = SVBGetNumOfConnectedCameras();
            Console.WriteLine("Cameras: " + n);
            if (n > 0) {
                IntPtr buf = Marshal.AllocHGlobal(256);
                int retInfo = SVBGetCameraInfo(buf, 0);
                int cid = Marshal.ReadInt32(buf, 100);
                Console.WriteLine("retInfo: " + retInfo + " CameraID: " + cid);

                int openRet = SVBOpenCamera(cid);
                Console.WriteLine("SVBOpenCamera(" + cid + ") = " + openRet);
            }
        } catch(Exception ex) {
            Console.WriteLine("Error: " + ex.Message);
        }
    }
}
