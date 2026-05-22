# ASCOM Bridge - Persistent PowerShell process
# Reads JSON commands from stdin, writes JSON responses to stdout
# Keeps COM objects alive across calls

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::InputEncoding  = [System.Text.Encoding]::UTF8

# Ensure Windows Forms is available for UI dialogs
Add-Type -AssemblyName System.Windows.Forms

$telescope = $null
$camera    = $null

function Reply($obj) {
    $json = $obj | ConvertTo-Json -Compress -Depth 10
    [Console]::WriteLine($json)
    [Console]::Out.Flush()
}

while ($true) {
    try {
        $line = [Console]::ReadLine()
        if ($null -eq $line) { break }
        $line = $line.Trim()
        if ($line -eq '') { continue }

        $cmd = $line | ConvertFrom-Json
        $action = $cmd.action

        switch ($action) {

            # ── Mount ──────────────────────────────────────────────────────
            'mount:list' {
                $profile = New-Object -ComObject 'ASCOM.Utilities.Profile'
                $profile.DeviceType = 'Telescope'
                $devs = $profile.RegisteredDevices('Telescope')
                $list = @()
                for ($i = 0; $i -lt $devs.Count; $i++) {
                    $kv = $devs.Item($i)
                    $list += [PSCustomObject]@{ id = $kv.Key; name = $kv.Value; driver = $kv.Key }
                }
                Reply @{ ok = $true; devices = $list }
            }

            'mount:connect' {
                if ($telescope) {
                    try { $telescope.Connected = $false } catch {}
                    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($telescope) | Out-Null
                    $telescope = $null
                }
                $telescope = New-Object -ComObject $cmd.driverId
                $telescope.Connected = $true
                if (-not $telescope.Connected) {
                    Reply @{ ok = $false; error = 'Driver returned Connected=false' }
                } else {
                    Reply @{
                        ok              = $true
                        name            = [string]$telescope.Name
                        canSlewAsync    = [bool]$telescope.CanSlewAsync
                        canSetTracking  = [bool]$telescope.CanSetTracking
                        equatorialSystem = [int]$telescope.EquatorialSystem
                    }
                }
            }

            'mount:disconnect' {
                if ($telescope) {
                    try { $telescope.Connected = $false } catch {}
                    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($telescope) | Out-Null
                    $telescope = $null
                }
                Reply @{ ok = $true }
            }

            'mount:gotoSun' {
                if (-not $telescope) { Reply @{ ok = $false; error = 'No mount connected' }; break }
                try {
                    if ($telescope.AtPark) { 
                        try { $telescope.Unpark() } catch {}
                        Start-Sleep -Milliseconds 500
                    }
                    
                    # Ensure tracking is ON
                    if (-not $telescope.Tracking) {
                        try { $telescope.Tracking = $true } catch {}
                        Start-Sleep -Milliseconds 200
                    }

                    # Set Solar Rate if supported
                    try { $telescope.TrackingRate = 2 } catch {}

                    # Fire the Slew
                    if ($telescope.CanSlewAsync) {
                        $telescope.SlewToCoordinatesAsync([double]$cmd.ra, [double]$cmd.dec)
                    } else {
                        $telescope.SlewToCoordinates([double]$cmd.ra, [double]$cmd.dec)
                    }
                    
                    Reply @{ ok = $true }
                } catch {
                    Reply @{ ok = $false; error = $_.Exception.Message }
                }
            }

            'mount:abort' {
                if ($telescope) { try { $telescope.AbortSlew() } catch {} }
                Reply @{ ok = $true }
            }

            'mount:setTracking' {
                if (-not $telescope) { Reply @{ ok = $false; error = 'No mount connected' }; break }
                try {
                    $mode = $cmd.mode
                    if ($mode -eq 'off') {
                        $telescope.Tracking = $false
                    } else {
                        # Turn tracking ON first
                        $telescope.Tracking = $true
                        # Set rate if supported
                        if ($mode -eq 'solar') { 
                            try { $telescope.TrackingRate = 2 } catch { } 
                        }
                        elseif ($mode -eq 'sidereal') { 
                            try { $telescope.TrackingRate = 0 } catch { } 
                        }
                    }
                    Reply @{ ok = $true }
                } catch {
                    Reply @{ ok = $false; error = $_.Exception.Message }
                }
            }

            'mount:home' {
                if (-not $telescope) { Reply @{ ok = $false; error = 'No mount connected' }; break }
                try {
                    if ($telescope.AtPark) { try { $telescope.Unpark() } catch {} }
                    if ($telescope.CanFindHome) { $telescope.FindHome() }
                    elseif ($telescope.CanPark) { $telescope.Park() }
                    else { throw "Mount does not support FindHome or Park" }
                    Reply @{ ok = $true }
                } catch {
                    Reply @{ ok = $false; error = $_.Exception.Message }
                }
            }

            'mount:move' {
                if (-not $telescope) { Reply @{ ok = $false; error = 'No mount connected' }; break }
                try {
                    # axis 0 = RA, 1 = Dec. Rate in deg/sec.
                    $telescope.MoveAxis($cmd.axis, $cmd.rate)
                    Reply @{ ok = $true }
                } catch {
                    Reply @{ ok = $false; error = $_.Exception.Message }
                }
            }

            'mount:pulseGuide' {
                if (-not $telescope) { Reply @{ ok = $false; error = 'No mount connected' }; break }
                try {
                    # direction: 0=North, 1=South, 2=East, 3=West (ASCOM GuideDirections)
                    # duration: milliseconds
                    $telescope.PulseGuide($cmd.direction, [int]$cmd.duration)
                    Reply @{ ok = $true }
                } catch {
                    Reply @{ ok = $false; error = $_.Exception.Message }
                }
            }

            'mount:status' {
                if (-not $telescope) { Reply @{ connected = $false }; break }
                try {
                    Reply @{
                        connected = [bool]$telescope.Connected
                        slewing   = [bool]$telescope.Slewing
                        tracking  = [bool]$telescope.Tracking
                        atPark    = [bool]$telescope.AtPark
                        ra        = [double]$telescope.RightAscension
                        dec       = [double]$telescope.Declination
                        alt       = [double]$telescope.Altitude
                        az        = [double]$telescope.Azimuth
                    }
                } catch {
                    Reply @{ connected = $false; error = $_.Exception.Message }
                }
            }

            # ── Camera ────────────────────────────────────────────────────
            'camera:list' {
                $profile = New-Object -ComObject 'ASCOM.Utilities.Profile'
                $profile.DeviceType = 'Camera'
                $devs = $profile.RegisteredDevices('Camera')
                $list = @()
                for ($i = 0; $i -lt $devs.Count; $i++) {
                    $kv = $devs.Item($i)
                    $list += [PSCustomObject]@{ id = $kv.Key; name = $kv.Value; driver = $kv.Key }
                }
                Reply @{ ok = $true; devices = $list }
            }

            'camera:connect' {
                if ($camera) {
                    try { $camera.Connected = $false } catch {}
                    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($camera) | Out-Null
                    $camera = $null
                }
                $camera = New-Object -ComObject $cmd.driverId
                $camera.Connected = $true
                if (-not $camera.Connected) {
                    Reply @{ ok = $false; error = 'Camera returned Connected=false' }
                } else {
                    Reply @{
                        ok          = $true
                        name        = [string]$camera.Name
                        width       = [int]$camera.CameraXSize
                        height      = [int]$camera.CameraYSize
                        pixelSizeX  = [double]$camera.PixelSizeX
                        pixelSizeY  = [double]$camera.PixelSizeY
                        gainMin     = [int]$camera.GainMin
                        gainMax     = [int]$camera.GainMax
                        exposureMin = [double]$camera.ExposureMin
                        exposureMax = [double]$camera.ExposureMax
                    }
                }
            }

            'camera:disconnect' {
                if ($camera) {
                    try { $camera.Connected = $false } catch {}
                    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($camera) | Out-Null
                    $camera = $null
                }
                Reply @{ ok = $true }
            }

            'camera:setGain' {
                if (-not $camera) { Reply @{ ok = $false; error = 'No camera' }; break }
                try { $camera.Gain = [int]$cmd.gain; Reply @{ ok = $true } }
                catch { Reply @{ ok = $false; error = $_.Exception.Message } }
            }

            'camera:expose' {
                # Take a single short exposure and return pixel data as base64 RGBA
                if (-not $camera) { Reply @{ ok = $false; error = 'No camera' }; break }
                try {
                    $dur = [double]$cmd.duration   # seconds
                    $camera.StartExposure($dur, $true)
                    $deadline = (Get-Date).AddSeconds([Math]::Max(10, $dur * 3))
                    while (-not $camera.ImageReady) {
                        if ((Get-Date) -gt $deadline) { throw 'Exposure timeout' }
                        Start-Sleep -Milliseconds 50
                    }
                    $arr = $camera.ImageArray       # [width, height] 2D int array
                    $w   = [int]$camera.NumX
                    $h   = [int]$camera.NumY
                    $maxADU = [int]$camera.MaxADU
                    if ($maxADU -le 0) { $maxADU = 65535 }

                    $rgba = New-Object byte[] ($w * $h * 4)
                    for ($y = 0; $y -lt $h; $y++) {
                        for ($x = 0; $x -lt $w; $x++) {
                            $raw = $arr[$x, $y]
                            $v   = [Math]::Min(255, [int](($raw / $maxADU) * 255))
                            $idx = ($y * $w + $x) * 4
                            $rgba[$idx]     = $v
                            $rgba[$idx + 1] = $v
                            $rgba[$idx + 2] = $v
                            $rgba[$idx + 3] = 255
                        }
                    }
                    $b64 = [Convert]::ToBase64String($rgba)
                    Reply @{ ok = $true; width = $w; height = $h; data = $b64 }
                } catch {
                    Reply @{ ok = $false; error = $_.Exception.Message }
                }
            }

            'camera:status' {
                if (-not $camera) { Reply @{ connected = $false }; break }
                try { Reply @{ connected = [bool]$camera.Connected } }
                catch { Reply @{ connected = $false } }
            }

            # ── Chooser (opens native ASCOM dialog) ───────────────────────
            'mount:choose' {
                try {
                    $chooser = New-Object -ComObject 'ASCOM.Utilities.Chooser'
                    $chooser.DeviceType = 'Telescope'
                    $id = $chooser.Choose('')
                    if ($null -ne $id -and $id -ne '') {
                        Reply @{ ok = $true; driverId = $id }
                    } else {
                        Reply @{ ok = $false; error = 'User cancelled chooser' }
                    }
                } catch {
                    Reply @{ ok = $false; error = $_.Exception.Message }
                } finally {
                    if ($chooser) { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($chooser) | Out-Null }
                }
            }

            'camera:choose' {
                try {
                    $chooser = New-Object -ComObject 'ASCOM.Utilities.Chooser'
                    $chooser.DeviceType = 'Camera'
                    $id = $chooser.Choose('')
                    if ($null -ne $id -and $id -ne '') {
                        Reply @{ ok = $true; driverId = $id }
                    } else {
                        Reply @{ ok = $false; error = 'User cancelled chooser' }
                    }
                } catch {
                    Reply @{ ok = $false; error = $_.Exception.Message }
                } finally {
                    if ($chooser) { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($chooser) | Out-Null }
                }
            }

            'ping' {
                Reply @{ ok = $true; pong = $true }
            }

            'diagnostics' {
                $d = @{
                    is32bit        = (-not [Environment]::Is64BitProcess)
                    psVersion      = $PSVersionTable.PSVersion.ToString()
                    ascomPlatform  = $false
                    ascomPath      = ''
                    chooserOk      = $false
                    profileOk      = $false
                    errors         = @()
                }

                # Check ASCOM folder
                $paths = @(
                    'C:\Program Files (x86)\Common Files\ASCOM',
                    'C:\Program Files\Common Files\ASCOM',
                    'C:\Program Files (x86)\ASCOM'
                )
                foreach ($p in $paths) {
                    if (Test-Path $p) { $d.ascomPlatform = $true; $d.ascomPath = $p; break }
                }

                # Check registry key
                if (Test-Path 'HKLM:\SOFTWARE\ASCOM') { $d.ascomPlatform = $true; $d.ascomReg = $true }
                if (Test-Path 'HKLM:\SOFTWARE\WOW6432Node\ASCOM') { $d.ascomPlatform = $true; $d.ascomReg32 = $true }

                # Try instantiating Chooser
                try {
                    $ch = New-Object -ComObject 'ASCOM.Utilities.Chooser'
                    $d.chooserOk = $true
                    try { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($ch) | Out-Null } catch {}
                } catch {
                    $d.errors += "Chooser: $($_.Exception.Message)"
                }

                # Try instantiating Profile
                try {
                    $pr = New-Object -ComObject 'ASCOM.Utilities.Profile'
                    $d.profileOk = $true
                    try { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($pr) | Out-Null } catch {}
                } catch {
                    $d.errors += "Profile: $($_.Exception.Message)"
                }

                Reply $d
            }

            default {
                Reply @{ ok = $false; error = "Unknown action: $action" }
            }
        }
    } catch {
        Reply @{ ok = $false; error = $_.Exception.Message }
    }
}
