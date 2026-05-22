#include <stdio.h>
#include <windows.h>

typedef int (*SVBGetNum_t)(void);
typedef int (*SVBGetCameraInfo_t)(void*, int);
typedef int (*SVBOpenCamera_t)(int);
typedef int (*SVBCloseCamera_t)(int);

int main() {
    HMODULE hLib = LoadLibraryA("C:\\Users\\diego\\Desktop\\Proyectos publicos\\Suncapture - Gemini\\resources\\SVBCameraSDK.dll");
    if (!hLib) {
        printf("Failed to load DLL\n");
        return 1;
    }
    SVBGetNum_t getNum = (SVBGetNum_t)GetProcAddress(hLib, "SVBGetNumOfConnectedCameras");
    SVBOpenCamera_t openCam = (SVBOpenCamera_t)GetProcAddress(hLib, "SVBOpenCamera");
    SVBGetCameraInfo_t getInfo = (SVBGetCameraInfo_t)GetProcAddress(hLib, "SVBGetCameraInfo");

    int n = getNum();
    printf("Num: %d\n", n);
    if (n > 0) {
        char buf[256];
        getInfo(buf, 0);
        int cid = *(int*)(buf + 100);
        int dev = *(int*)(buf + 96);
        printf("DeviceID: %d CameraID: %d\n", dev, cid);

        int ret = openCam(cid);
        printf("Open(cid): %d\n", ret);

        int ret2 = openCam(0);
        printf("Open(0): %d\n", ret2);
    }
    return 0;
}
