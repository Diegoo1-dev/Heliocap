@echo off
"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /r:System.Windows.Forms.dll /target:exe /out:helper\SVBNative.exe helper\SVBNative.cs
