/**
 * SVBony DirectShow Capture Helper — C# 5 compatible (csc.exe .NET 4)
 * Build: "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /target:exe /out:SVBCapture.exe SVBCapture.cs
 * Protocol: stdin commands -> stdout JSON lines
 *   stdin:  "list" | "connect:<name>" | "frame" | "disconnect" | "quit"
 *   stdout: {"type":"ready"} | {"type":"cameras","list":[...]} |
 *           {"type":"connected","width":W,"height":H} |
 *           {"type":"frame","width":W,"height":H,"data":"<base64 RGBA>"} |
 *           {"type":"error","msg":"..."} | {"type":"disconnected"}
 */
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

// ── COM Interfaces ────────────────────────────────────────────────────────────

[ComImport, Guid("55272A00-42CB-11CE-8135-00AA004BB851"),
 InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPropertyBag {
    [PreserveSig] int Read([MarshalAs(UnmanagedType.LPWStr)] string pszPropName,
        [In, Out, MarshalAs(UnmanagedType.Struct)] ref object pVar, IntPtr pErrorLog);
    [PreserveSig] int Write([MarshalAs(UnmanagedType.LPWStr)] string pszPropName,
        [In, MarshalAs(UnmanagedType.Struct)] ref object pVar);
}

[ComImport, Guid("29840822-5B84-11D0-BD3B-00A0C911CE86"),
 InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ICreateDevEnum {
    [PreserveSig] int CreateClassEnumerator(
        [In] ref Guid clsidDeviceClass,
        [Out, MarshalAs(UnmanagedType.Interface)] out IEnumMoniker ppEnumMoniker,
        [In] int dwFlags);
}

[ComImport, Guid("00000102-0000-0000-C000-000000000046"),
 InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IEnumMoniker {
    [PreserveSig] int Next([In] int celt,
        [Out, MarshalAs(UnmanagedType.LPArray, SizeParamIndex = 0)] IMoniker[] rgelt,
        IntPtr pceltFetched);
    [PreserveSig] int Skip([In] int celt);
    [PreserveSig] int Reset();
    [PreserveSig] int Clone([Out, MarshalAs(UnmanagedType.Interface)] out IEnumMoniker ppEnum);
}

[ComImport, Guid("0000000F-0000-0000-C000-000000000046"),
 InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMoniker {
    // IPersist (vtable slot 3)
    void GetClassID([Out] out Guid pClassID);
    // IPersistStream (vtable slots 4-7)
    [PreserveSig] int IsDirty();
    void Load([In, MarshalAs(UnmanagedType.Interface)] object pStm);
    void Save([In, MarshalAs(UnmanagedType.Interface)] object pStm,
              [In, MarshalAs(UnmanagedType.Bool)] bool fClearDirty);
    void GetSizeMax([Out] out long pcbSize);
    // IMoniker (vtable slots 8+)
    [PreserveSig] int BindToObject([In] IntPtr pbc, [In] IntPtr pmkToLeft,
        [In] ref Guid riidResult, [Out] out IntPtr ppvResult);
    void BindToStorage([In] IntPtr pbc, [In] IntPtr pmkToLeft,
        [In] ref Guid riid, [Out, MarshalAs(UnmanagedType.IUnknown)] out object ppvObj);
    void Reduce([In] IntPtr pbc, [In] int dwReduceHowFar, [In, Out] ref IntPtr ppmkToLeft,
        [Out, MarshalAs(UnmanagedType.Interface)] out IMoniker ppmkReduced);
    void ComposeWith([In] IMoniker pmkRight, [In, MarshalAs(UnmanagedType.Bool)] bool fOnlyIfNotGeneric,
        [Out, MarshalAs(UnmanagedType.Interface)] out IMoniker ppmkComposite);
    void Enum([In, MarshalAs(UnmanagedType.Bool)] bool fForward,
        [Out, MarshalAs(UnmanagedType.Interface)] out IEnumMoniker ppenumMoniker);
    [PreserveSig] int IsEqual([In] IMoniker pmkOtherMoniker);
    void Hash([Out] out int pdwHash);
    [PreserveSig] int IsRunning([In] IntPtr pbc, [In] IMoniker pmkToLeft, [In] IMoniker pmkNewlyRunning);
    void GetTimeOfLastChange([In] IntPtr pbc, [In] IMoniker pmkToLeft,
        [Out] out System.Runtime.InteropServices.ComTypes.FILETIME pFileTime);
    void Inverse([Out, MarshalAs(UnmanagedType.Interface)] out IMoniker ppmk);
    void CommonPrefixWith([In] IMoniker pmkOther, [Out, MarshalAs(UnmanagedType.Interface)] out IMoniker ppmkPrefix);
    void RelativePathTo([In] IMoniker pmkOther, [Out, MarshalAs(UnmanagedType.Interface)] out IMoniker ppmkRelPath);
    void GetDisplayName([In] IntPtr pbc, [In] IMoniker pmkToLeft,
        [Out, MarshalAs(UnmanagedType.LPWStr)] out string ppszDisplayName);
    void ParseDisplayName([In] IntPtr pbc, [In] IMoniker pmkToLeft,
        [In, MarshalAs(UnmanagedType.LPWStr)] string pszDisplayName,
        [Out] out int pchEaten, [Out, MarshalAs(UnmanagedType.Interface)] out IMoniker ppmkOut);
    void IsSystemMoniker([Out] out int pdwMksys);
}

[ComImport, Guid("56a8689f-0ad4-11ce-b03a-0020af0ba770"),
 InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IBaseFilter {
    void GetClassID([Out] out Guid pClassID);
    [PreserveSig] int Stop();
    [PreserveSig] int Pause();
    [PreserveSig] int Run([In] long tStart);
    [PreserveSig] int GetState([In] int dwMilliSecsTimeout, [Out] out int filtState);
    [PreserveSig] int SetSyncSource([In] IntPtr pClock);
    [PreserveSig] int GetSyncSource([Out] IntPtr ppClock);
    [PreserveSig] int EnumPins([Out, MarshalAs(UnmanagedType.Interface)] out IEnumPins ppEnum);
    [PreserveSig] int FindPin([In, MarshalAs(UnmanagedType.LPWStr)] string Id,
        [Out, MarshalAs(UnmanagedType.Interface)] out IPin ppPin);
    void QueryFilterInfo([Out] FilterInfo pInfo);
    [PreserveSig] int JoinFilterGraph([In, MarshalAs(UnmanagedType.Interface)] IFilterGraph pGraph,
        [In, MarshalAs(UnmanagedType.LPWStr)] string pName);
    void QueryVendorInfo([Out, MarshalAs(UnmanagedType.LPWStr)] out string pVendorInfo);
}

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
struct FilterInfo {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
    public string achName;
    [MarshalAs(UnmanagedType.Interface)]
    public IFilterGraph pGraph;
}

[ComImport, Guid("56A86892-0AD4-11CE-B03A-0020AF0BA770"),
 InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IEnumPins {
    [PreserveSig] int Next([In] int celt,
        [Out, MarshalAs(UnmanagedType.LPArray, SizeParamIndex = 0)] IPin[] rgelt,
        IntPtr pceltFetched);
    [PreserveSig] int Skip([In] int celt);
    [PreserveSig] int Reset();
    [PreserveSig] int Clone([Out, MarshalAs(UnmanagedType.Interface)] out IEnumPins ppEnum);
}

[ComImport, Guid("56A86891-0AD4-11CE-B03A-0020AF0BA770"),
 InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPin {
    [PreserveSig] int Connect([In, MarshalAs(UnmanagedType.Interface)] IPin pReceivePin, [In] IntPtr pmt);
    [PreserveSig] int ReceiveConnection([In, MarshalAs(UnmanagedType.Interface)] IPin pConnector, [In] IntPtr pmt);
    [PreserveSig] int Disconnect();
    [PreserveSig] int ConnectedTo([Out, MarshalAs(UnmanagedType.Interface)] out IPin pPin);
    [PreserveSig] int ConnectionMediaType([Out] IntPtr pmt);
    [PreserveSig] int QueryPinInfo([Out] PinInfo pInfo);
    [PreserveSig] int QueryDirection([Out] out PinDirection pPinDir);
    [PreserveSig] int QueryId([Out, MarshalAs(UnmanagedType.LPWStr)] out string Id);
    [PreserveSig] int QueryAccept([In] IntPtr pmt);
    [PreserveSig] int EnumMediaTypes([Out, MarshalAs(UnmanagedType.Interface)] out IEnumMediaTypes ppEnum);
    [PreserveSig] int QueryInternalConnections([Out, MarshalAs(UnmanagedType.LPArray)] IPin[] apPin, [In, Out] ref int nPin);
    [PreserveSig] int EndOfStream();
    [PreserveSig] int BeginFlush();
    [PreserveSig] int EndFlush();
    [PreserveSig] int NewSegment([In] long tStart, [In] long tStop, [In] double dRate);
}

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
struct PinInfo {
    [MarshalAs(UnmanagedType.Interface)]
    public IBaseFilter pFilter;
    public PinDirection dir;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
    public string achName;
}

enum PinDirection { Input, Output }

[ComImport, Guid("89C31040-846B-11CE-97D3-00AA0055595A"),
 InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IEnumMediaTypes {
    [PreserveSig] int Next([In] int celt, [Out] IntPtr rgelt, IntPtr pceltFetched);
    [PreserveSig] int Skip([In] int celt);
    [PreserveSig] int Reset();
    [PreserveSig] int Clone([Out, MarshalAs(UnmanagedType.Interface)] out IEnumMediaTypes ppEnum);
}

[ComImport, Guid("56A8689A-0AD4-11CE-B03A-0020AF0BA770"),
 InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IFilterGraph {
    [PreserveSig] int AddFilter([In, MarshalAs(UnmanagedType.Interface)] IBaseFilter pFilter, [In, MarshalAs(UnmanagedType.LPWStr)] string pName);
    [PreserveSig] int RemoveFilter([In, MarshalAs(UnmanagedType.Interface)] IBaseFilter pFilter);
    [PreserveSig] int EnumFilters([Out, MarshalAs(UnmanagedType.Interface)] out IEnumFilters ppEnum);
    [PreserveSig] int FindFilterByName([In, MarshalAs(UnmanagedType.LPWStr)] string pName, [Out, MarshalAs(UnmanagedType.Interface)] out IBaseFilter ppFilter);
    [PreserveSig] int ConnectDirect([In, MarshalAs(UnmanagedType.Interface)] IPin ppinOut, [In, MarshalAs(UnmanagedType.Interface)] IPin ppinIn, [In] IntPtr pmt);
    [PreserveSig] int Reconnect([In, MarshalAs(UnmanagedType.Interface)] IPin ppin);
    [PreserveSig] int Disconnect([In, MarshalAs(UnmanagedType.Interface)] IPin ppin);
    [PreserveSig] int SetDefaultSyncSource();
}

[ComImport, Guid("56A868A9-0AD4-11CE-B03A-0020AF0BA770"),
 InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IEnumFilters {
    [PreserveSig] int Next([In] int celt, [Out, MarshalAs(UnmanagedType.LPArray, SizeParamIndex = 0)] IBaseFilter[] rgelt, IntPtr pceltFetched);
    [PreserveSig] int Skip([In] int celt);
    [PreserveSig] int Reset();
    void Clone([Out, MarshalAs(UnmanagedType.Interface)] out IEnumFilters ppEnum);
}

[ComImport, Guid("56A868B3-0AD4-11CE-B03A-0020AF0BA770"),
 InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IGraphBuilder : IFilterGraph {
    [PreserveSig] new int AddFilter([In, MarshalAs(UnmanagedType.Interface)] IBaseFilter pFilter, [In, MarshalAs(UnmanagedType.LPWStr)] string pName);
    [PreserveSig] new int RemoveFilter([In, MarshalAs(UnmanagedType.Interface)] IBaseFilter pFilter);
    [PreserveSig] new int EnumFilters([Out, MarshalAs(UnmanagedType.Interface)] out IEnumFilters ppEnum);
    [PreserveSig] new int FindFilterByName([In, MarshalAs(UnmanagedType.LPWStr)] string pName, [Out, MarshalAs(UnmanagedType.Interface)] out IBaseFilter ppFilter);
    [PreserveSig] new int ConnectDirect([In, MarshalAs(UnmanagedType.Interface)] IPin ppinOut, [In, MarshalAs(UnmanagedType.Interface)] IPin ppinIn, [In] IntPtr pmt);
    [PreserveSig] new int Reconnect([In, MarshalAs(UnmanagedType.Interface)] IPin ppin);
    [PreserveSig] new int Disconnect([In, MarshalAs(UnmanagedType.Interface)] IPin ppin);
    [PreserveSig] new int SetDefaultSyncSource();
    [PreserveSig] int Connect([In, MarshalAs(UnmanagedType.Interface)] IPin ppinOut, [In, MarshalAs(UnmanagedType.Interface)] IPin ppinIn);
    [PreserveSig] int Render([In, MarshalAs(UnmanagedType.Interface)] IPin ppinOut);
    [PreserveSig] int RenderFile([In, MarshalAs(UnmanagedType.LPWStr)] string lpcwstrFile, [In, MarshalAs(UnmanagedType.LPWStr)] string lpcwstrPlayList);
    [PreserveSig] int AddSourceFilter([In, MarshalAs(UnmanagedType.LPWStr)] string lpcwstrFileName, [In, MarshalAs(UnmanagedType.LPWStr)] string lpcwstrFilterName, [Out, MarshalAs(UnmanagedType.Interface)] out IBaseFilter ppFilter);
    void SetLogFile([In] IntPtr hFile);
    [PreserveSig] int Abort();
    [PreserveSig] int ShouldOperationContinue();
}

[ComImport, Guid("56A86897-0AD4-11CE-B03A-0020AF0BA770"),
 InterfaceType(ComInterfaceType.InterfaceIsIDispatch)]
interface IMediaControl {
    [PreserveSig] int Run();
    [PreserveSig] int Pause();
    [PreserveSig] int Stop();
    [PreserveSig] int GetState([In] int msTimeout, [Out] out int pfs);
    [PreserveSig] int RenderFile([In, MarshalAs(UnmanagedType.BStr)] string strFilename);
    [PreserveSig] int AddSourceFilter([In, MarshalAs(UnmanagedType.BStr)] string strFilename, [Out, MarshalAs(UnmanagedType.Interface)] out object ppUnk);
    [PreserveSig] int get_FilterCollection([Out, MarshalAs(UnmanagedType.Interface)] out object ppUnk);
    [PreserveSig] int get_RegFilterCollection([Out, MarshalAs(UnmanagedType.Interface)] out object ppUnk);
    [PreserveSig] int StopWhenReady();
}

[ComImport, Guid("C1F400A0-3F08-11D3-9F0B-006008039E37"),
 InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISampleGrabber {
    [PreserveSig] int SetOneShot([In, MarshalAs(UnmanagedType.Bool)] bool OneShot);
    [PreserveSig] int SetMediaType([In] IntPtr pType);
    [PreserveSig] int GetConnectedMediaType([Out] IntPtr pType);
    [PreserveSig] int SetBufferSamples([In, MarshalAs(UnmanagedType.Bool)] bool BufferThem);
    [PreserveSig] int GetCurrentBuffer([In, Out] ref int pBufferSize, [In] IntPtr pBuffer);
    [PreserveSig] int GetCurrentSample([Out, MarshalAs(UnmanagedType.Interface)] out object ppSample);
    [PreserveSig] int SetCallback([In, MarshalAs(UnmanagedType.Interface)] object pCallback, [In] int WhichMethodToCallback);
}

[StructLayout(LayoutKind.Sequential)]
struct AM_MEDIA_TYPE {
    public Guid majortype;
    public Guid subtype;
    [MarshalAs(UnmanagedType.Bool)] public bool bFixedSizeSamples;
    [MarshalAs(UnmanagedType.Bool)] public bool bTemporalCompression;
    public uint lSampleSize;
    public Guid formattype;
    public IntPtr pUnk;
    public uint cbFormat;
    public IntPtr pbFormat;
}

[StructLayout(LayoutKind.Sequential)]
struct VIDEOINFOHEADER {
    public int srcLeft, srcTop, srcRight, srcBottom;
    public int dstLeft, dstTop, dstRight, dstBottom;
    public uint dwBitRate;
    public uint dwBitErrorRate;
    public long AvgTimePerFrame;
    // BITMAPINFOHEADER
    public int biSize, biWidth, biHeight, biPlanes, biBitCount;
    public uint biCompression, biSizeImage, biXPelsPerMeter, biYPelsPerMeter, biClrUsed, biClrImportant;
}

class Program {
    static readonly Guid CLSID_SystemDeviceEnum   = new Guid("62BE5D10-60EB-11D0-BD3B-00A0C911CE86");
    static readonly Guid CLSID_VideoInputDevCat   = new Guid("860BB310-5D01-11D0-BD3B-00A0C911CE86");
    static readonly Guid CLSID_FilterGraph        = new Guid("E436EBB3-524F-11CE-9F53-0020AF0BA770");
    static readonly Guid CLSID_SampleGrabber      = new Guid("C1F400A0-3F08-11D3-9F0B-006008039E37");
    static readonly Guid CLSID_NullRenderer       = new Guid("C1F400A4-3F08-11D3-9F0B-006008039E37");
    static readonly Guid MEDIATYPE_Video          = new Guid("73646976-0000-0010-8000-00AA00389B71");
    static readonly Guid MEDIASUBTYPE_RGB24       = new Guid("E436EB7D-524F-11CE-9F53-0020AF0BA770");
    static readonly Guid FORMAT_VideoInfo         = new Guid("05589F80-C356-11CE-BF01-00AA0055595A");
    static readonly Guid IID_IBaseFilter          = new Guid("56A8689F-0AD4-11CE-B03A-0020AF0BA770");
    static readonly Guid IID_IPropertyBag         = new Guid("55272A00-42CB-11CE-8135-00AA004BB851");

    static IGraphBuilder _graph  = null;
    static ISampleGrabber _grab  = null;
    static IBaseFilter _cap      = null;
    static IMediaControl _ctrl   = null;
    static int _width = 0, _height = 0;

    static void Out(string json) { Console.WriteLine(json); Console.Out.Flush(); }
    static string J(string s) { return s == null ? "" : s.Replace("\\","\\\\").Replace("\"","\\\"").Replace("\r","").Replace("\n"," "); }

    // Read camera names and CLSIDs from registry
    static List<KeyValuePair<string,string>> ListCamerasCLSIDs() {
        var result = new List<KeyValuePair<string,string>>();
        try {
            string keyPath = @"SOFTWARE\Classes\CLSID\{860BB310-5D01-11D0-BD3B-00A0C911CE86}\Instance";
            var key = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(keyPath);
            if (key == null) return result;
            foreach (string sub in key.GetSubKeyNames()) {
                var sk = key.OpenSubKey(sub);
                if (sk == null) { result.Add(new KeyValuePair<string,string>(sub, "")); continue; }
                object fn    = sk.GetValue("FriendlyName");
                object clsid = sk.GetValue("CLSID");
                string name     = fn    != null ? fn.ToString()    : sub;
                string clsidStr = clsid != null ? clsid.ToString() : "";
                result.Add(new KeyValuePair<string,string>(name, clsidStr));
                sk.Close();
            }
            key.Close();
        } catch(Exception ex) {
            Out("{\"type\":\"error\",\"msg\":\"ListCamerasCLSIDs: " + J(ex.Message) + "\"}");
        }
        return result;
    }

    static List<KeyValuePair<string,IMoniker>> ListCameras() {
        var list = new List<KeyValuePair<string,IMoniker>>();
        try {
            var sdeType = Type.GetTypeFromCLSID(CLSID_SystemDeviceEnum);
            if (sdeType == null) { Out("{\"type\":\"error\",\"msg\":\"SystemDeviceEnum not found\"}"); return list; }
            var sde = (ICreateDevEnum)Activator.CreateInstance(sdeType);
            Guid cat = CLSID_VideoInputDevCat;
            IEnumMoniker em;
            if (sde.CreateClassEnumerator(ref cat, out em, 0) != 0 || em == null) return list;

            // Get names from registry (more reliable than IPropertyBag)
            var regNames = ListCamerasCLSIDs();
            int idx = 0;

            IMoniker[] mons = new IMoniker[1];
            while (em.Next(1, mons, IntPtr.Zero) == 0 && mons[0] != null) {
                string name = (idx < regNames.Count) ? regNames[idx].Key : ("Camera " + idx);
                list.Add(new KeyValuePair<string,IMoniker>(name, mons[0]));
                idx++;
            }
        } catch(Exception ex) {
            Out("{\"type\":\"error\",\"msg\":\"ListCameras: " + J(ex.Message) + "\"}");
        }
        return list;
    }

    static void Connect(string filter) {
        Disconnect();
        var cams = ListCameras();
        IMoniker target = null; string foundName = "";
        foreach (var kv in cams) {
            if (kv.Key.IndexOf(filter, StringComparison.OrdinalIgnoreCase) >= 0) {
                target = kv.Value; foundName = kv.Key; break;
            }
        }
        if (target == null) { Out("{\"type\":\"error\",\"msg\":\"Camera not found: " + J(filter) + "\"}"); return; }
        Out("{\"type\":\"log\",\"msg\":\"Found camera: " + J(foundName) + "\"}");

        try {
            // Try IUnknown first to see if binding works at all
            Guid unkId = new Guid("00000000-0000-0000-C000-000000000046");
            IntPtr capPtr = IntPtr.Zero;
            int btoHr = target.BindToObject(IntPtr.Zero, IntPtr.Zero, ref unkId, out capPtr);
            Console.Error.WriteLine("[DEBUG] BindToObject(IUnknown) hr=0x" + ((uint)btoHr).ToString("X8") + " ptr=" + capPtr);
            if (btoHr != 0 || capPtr == IntPtr.Zero) {
                // Try with a bind context
                IntPtr pbc = IntPtr.Zero;
                int bcHr = CreateBindCtx(0, out pbc);
                Console.Error.WriteLine("[DEBUG] CreateBindCtx hr=0x" + ((uint)bcHr).ToString("X8") + " pbc=" + pbc);
                btoHr = target.BindToObject(pbc, IntPtr.Zero, ref unkId, out capPtr);
                Console.Error.WriteLine("[DEBUG] BindToObject(IUnknown,pbc) hr=0x" + ((uint)btoHr).ToString("X8") + " ptr=" + capPtr);
                if (pbc != IntPtr.Zero) Marshal.Release(pbc);
            }
            if (btoHr != 0 || capPtr == IntPtr.Zero) {
                Out("{\"type\":\"error\",\"msg\":\"BindToObject failed hr=0x" + ((uint)btoHr).ToString("X8") + "\"}");
                return;
            }
            // QI for IBaseFilter
            Guid bfGuid = IID_IBaseFilter;
            IntPtr bfPtr = IntPtr.Zero;
            int qiHr = Marshal.QueryInterface(capPtr, ref bfGuid, out bfPtr);
            Console.Error.WriteLine("[DEBUG] QI IBaseFilter hr=0x" + ((uint)qiHr).ToString("X8") + " ptr=" + bfPtr);
            Marshal.Release(capPtr);
            if (qiHr != 0 || bfPtr == IntPtr.Zero) {
                Out("{\"type\":\"error\",\"msg\":\"QI IBaseFilter failed hr=0x" + ((uint)qiHr).ToString("X8") + "\"}");
                return;
            }
            _cap = (IBaseFilter)Marshal.GetObjectForIUnknown(bfPtr);
            Marshal.Release(bfPtr);
            Out("{\"type\":\"log\",\"msg\":\"BindToObject OK\"}");
        } catch(Exception ex) { Out("{\"type\":\"error\",\"msg\":\"BindToObject: " + J(ex.Message) + "\"}"); return; }

        try {
            _graph = (IGraphBuilder)Activator.CreateInstance(Type.GetTypeFromCLSID(CLSID_FilterGraph));
            _graph.AddFilter(_cap, "Capture");
            Out("{\"type\":\"log\",\"msg\":\"FilterGraph created, capture added\"}");
        } catch(Exception ex) { Out("{\"type\":\"error\",\"msg\":\"FilterGraph: " + J(ex.Message) + "\"}"); return; }

        IBaseFilter grabFilter;
        try {
            grabFilter = (IBaseFilter)Activator.CreateInstance(Type.GetTypeFromCLSID(CLSID_SampleGrabber));
            _grab = (ISampleGrabber)grabFilter;
            _graph.AddFilter(grabFilter, "SampleGrabber");
            Out("{\"type\":\"log\",\"msg\":\"SampleGrabber created\"}");
        } catch(Exception ex) { Out("{\"type\":\"error\",\"msg\":\"SampleGrabber: " + J(ex.Message) + "\"}"); return; }

        try {
            int mtSz = Marshal.SizeOf(typeof(AM_MEDIA_TYPE));
            IntPtr pmt = Marshal.AllocHGlobal(mtSz);
            Marshal.StructureToPtr(new AM_MEDIA_TYPE {
                majortype = MEDIATYPE_Video,
                subtype = MEDIASUBTYPE_RGB24,
                formattype = FORMAT_VideoInfo,
                bFixedSizeSamples = true
            }, pmt, false);
            int hr = _grab.SetMediaType(pmt);
            Marshal.FreeHGlobal(pmt);
            Out("{\"type\":\"log\",\"msg\":\"SetMediaType hr=" + hr + "\"}");
        } catch(Exception ex) { Out("{\"type\":\"error\",\"msg\":\"SetMediaType: " + J(ex.Message) + "\"}"); return; }

        _grab.SetBufferSamples(true);
        _grab.SetOneShot(false);

        IBaseFilter nullFilter;
        try {
            nullFilter = (IBaseFilter)Activator.CreateInstance(Type.GetTypeFromCLSID(CLSID_NullRenderer));
            _graph.AddFilter(nullFilter, "NullRenderer");
            Out("{\"type\":\"log\",\"msg\":\"NullRenderer added\"}");
        } catch(Exception ex) { Out("{\"type\":\"error\",\"msg\":\"NullRenderer: " + J(ex.Message) + "\"}"); return; }

        try {
            var capOut  = GetPin(_cap,      PinDirection.Output, 0);
            var grabIn  = GetPin(grabFilter, PinDirection.Input, 0);
            var grabOut = GetPin(grabFilter, PinDirection.Output, 0);
            var nullIn  = GetPin(nullFilter, PinDirection.Input, 0);
            Out("{\"type\":\"log\",\"msg\":\"Pins: capOut=" + (capOut!=null?"OK":"NULL") + " grabIn=" + (grabIn!=null?"OK":"NULL") + " grabOut=" + (grabOut!=null?"OK":"NULL") + " nullIn=" + (nullIn!=null?"OK":"NULL") + "\"}");

            int hr = _graph.Connect(capOut, grabIn);
            Out("{\"type\":\"log\",\"msg\":\"Connect cap->grab hr=" + hr.ToString("X8") + "\"}");
            if (hr != 0) { Out("{\"type\":\"error\",\"msg\":\"cap->grab failed: " + hr.ToString("X8") + "\"}"); return; }

            hr = _graph.Connect(grabOut, nullIn);
            Out("{\"type\":\"log\",\"msg\":\"Connect grab->null hr=" + hr.ToString("X8") + "\"}");
            if (hr != 0) { Out("{\"type\":\"error\",\"msg\":\"grab->null failed: " + hr.ToString("X8") + "\"}"); return; }
        } catch(Exception ex) { Out("{\"type\":\"error\",\"msg\":\"Connect pins: " + J(ex.Message) + "\"}"); return; }

        try {
            int mtSz = Marshal.SizeOf(typeof(AM_MEDIA_TYPE));
            IntPtr pConnMT = Marshal.AllocHGlobal(mtSz);
            Marshal.StructureToPtr(new AM_MEDIA_TYPE(), pConnMT, false);
            _grab.GetConnectedMediaType(pConnMT);
            var connMT = (AM_MEDIA_TYPE)Marshal.PtrToStructure(pConnMT, typeof(AM_MEDIA_TYPE));
            if (connMT.pbFormat != IntPtr.Zero) {
                var vih = (VIDEOINFOHEADER)Marshal.PtrToStructure(connMT.pbFormat, typeof(VIDEOINFOHEADER));
                _width = Math.Abs(vih.biWidth);
                _height = Math.Abs(vih.biHeight);
            }
            Marshal.FreeHGlobal(pConnMT);
            Out("{\"type\":\"log\",\"msg\":\"MediaType: " + _width + "x" + _height + "\"}");
        } catch(Exception ex) { Out("{\"type\":\"log\",\"msg\":\"GetConnectedMediaType: " + J(ex.Message) + "\"}"); }

        try {
            _ctrl = (IMediaControl)_graph;
            int hr = _ctrl.Run();
            Out("{\"type\":\"log\",\"msg\":\"IMediaControl.Run hr=" + hr + "\"}");
        } catch(Exception ex) { Out("{\"type\":\"error\",\"msg\":\"Run: " + J(ex.Message) + "\"}"); return; }

        Out("{\"type\":\"connected\",\"name\":\"" + J(foundName) + "\",\"width\":" + _width + ",\"height\":" + _height + "}");
    }

    static void SendFrame() {
        if (_grab == null) { Out("{\"type\":\"error\",\"msg\":\"Not connected\"}"); return; }
        try {
            int sz = 0;
            int hr = _grab.GetCurrentBuffer(ref sz, IntPtr.Zero);
            if (hr != 0 || sz <= 0) { Out("{\"type\":\"noframe\"}"); return; }
            IntPtr pBuf = Marshal.AllocHGlobal(sz);
            hr = _grab.GetCurrentBuffer(ref sz, pBuf);
            if (hr != 0) { Marshal.FreeHGlobal(pBuf); Out("{\"type\":\"noframe\"}"); return; }
            byte[] raw = new byte[sz];
            Marshal.Copy(pBuf, raw, 0, sz);
            Marshal.FreeHGlobal(pBuf);

            int w = _width, h = _height;
            if (w <= 0 || h <= 0) { Out("{\"type\":\"noframe\"}"); return; }
            int bpp = sz / (w * h);
            if (bpp < 3) bpp = 3;

            // DirectShow RGB24 is bottom-up BGR → convert to top-down RGBA
            byte[] rgba = new byte[w * h * 4];
            for (int y = 0; y < h; y++) {
                int srcRow = h - 1 - y;
                for (int x = 0; x < w; x++) {
                    int si = (srcRow * w + x) * bpp;
                    int di = (y * w + x) * 4;
                    if (si + 2 < raw.Length) {
                        rgba[di]     = raw[si + 2]; // R
                        rgba[di + 1] = raw[si + 1]; // G
                        rgba[di + 2] = raw[si];     // B
                        rgba[di + 3] = 255;
                    }
                }
            }
            string b64 = Convert.ToBase64String(rgba);
            Out("{\"type\":\"frame\",\"width\":" + w + ",\"height\":" + h + ",\"data\":\"" + b64 + "\"}");
        } catch(Exception ex) {
            Out("{\"type\":\"error\",\"msg\":\"Frame: " + J(ex.Message) + "\"}");
        }
    }

    static void Disconnect() {
        try {
            if (_ctrl != null) { _ctrl.Stop(); _ctrl = null; }
            _grab = null; _cap = null; _graph = null;
            _width = 0; _height = 0;
        } catch { }
    }

    static IPin GetPin(IBaseFilter filter, PinDirection dir, int idx) {
        IEnumPins ep; filter.EnumPins(out ep);
        IPin[] p = new IPin[1]; int cnt = 0;
        while (ep.Next(1, p, IntPtr.Zero) == 0 && p[0] != null) {
            PinDirection d; p[0].QueryDirection(out d);
            if (d == dir) { if (cnt++ == idx) return p[0]; }
        }
        return null;
    }

    [DllImport("ole32.dll")] static extern int CoInitializeEx(IntPtr pv, uint dw);
    [DllImport("ole32.dll")] static extern void CoUninitialize();
    [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
    static extern bool SetDllDirectory(string path);

    static void Main(string[] args) {
        // Set DLL search path so CKCamDSFilter64.ax can find VTCamera.dll (same as SVBCameraSDK.dll)
        string exeDir = System.IO.Path.GetDirectoryName(System.Reflection.Assembly.GetExecutingAssembly().Location);
        bool dllDirOk = SetDllDirectory(exeDir);
        // Also check if VTCamera.dll exists there
        bool vtcamExists = System.IO.File.Exists(System.IO.Path.Combine(exeDir, "VTCamera.dll"));
        Console.Error.WriteLine("[DEBUG] exeDir=" + exeDir + " SetDllDir=" + dllDirOk + " VTCamera.dll exists=" + vtcamExists);

        CoInitializeEx(IntPtr.Zero, 0x2); // STA
        Out("{\"type\":\"ready\"}");

        // Immediately list cameras
        var cams = ListCameras();
        var sb = new StringBuilder("[");
        bool first = true;
        foreach (var kv in cams) {
            if (!first) sb.Append(",");
            sb.Append("\"").Append(J(kv.Key)).Append("\"");
            first = false;
        }
        sb.Append("]");
        Out("{\"type\":\"cameras\",\"list\":" + sb.ToString() + "}");

        string line;
        while ((line = Console.ReadLine()) != null) {
            line = line.Trim();
            if (line.StartsWith("connect:")) {
                Connect(line.Substring("connect:".Length).Trim());
            } else if (line == "frame") {
                SendFrame();
            } else if (line == "list") {
                cams = ListCameras();
                sb = new StringBuilder("["); first = true;
                foreach (var kv in cams) {
                    if (!first) sb.Append(",");
                    sb.Append("\"").Append(J(kv.Key)).Append("\"");
                    first = false;
                }
                sb.Append("]");
                Out("{\"type\":\"cameras\",\"list\":" + sb.ToString() + "}");
            } else if (line == "disconnect") {
                Disconnect();
                Out("{\"type\":\"disconnected\"}");
            } else if (line == "quit") {
                Disconnect();
                break;
            }
        }
        CoUninitialize();
    }
}
