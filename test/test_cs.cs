using System;
using System.Runtime.InteropServices;

class Program {
    [DllImport("..\\resources\\SVBCameraSDK.dll", CallingConvention = CallingConvention.Cdecl)]
    public static extern int SVBGetNumOfConnectedCameras();

    [DllImport("..\\resources\\SVBCameraSDK.dll", CallingConvention = CallingConvention.Cdecl)]
    public static extern int SVBGetCameraInfo(IntPtr pInfo, int index);

    [DllImport("..\\resources\\SVBCameraSDK.dll", CallingConvention = CallingConvention.Cdecl)]
    public static extern int SVBOpenCamera(int id);

    static void Main() {
        try {
            int n = SVBGetNumOfConnectedCameras();
            Console.WriteLine("Cameras: " + n);
            if (n > 0) {
                IntPtr buf = Marshal.AllocHGlobal(256);
                int retInfo = SVBGetCameraInfo(buf, 0);
                int cid = Marshal.ReadInt32(buf, 100);
                int dev = Marshal.ReadInt32(buf, 96);
                Console.WriteLine("retInfo: " + retInfo + " CameraID: " + cid + " DeviceID: " + dev);

                int openRet = SVBOpenCamera(cid);
                Console.WriteLine("SVBOpenCamera(" + cid + ") = " + openRet);
            }
        } catch(Exception ex) {
            Console.WriteLine("Error: " + ex.Message);
        }
    }
}
