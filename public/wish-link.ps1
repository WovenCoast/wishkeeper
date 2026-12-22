# Finds your Genshin Impact wish history link and copies it to the clipboard.
#
# It reads the game's log to find where the game is installed, then reads the game's web cache
# to find the link. It changes nothing on your PC. The only thing it contacts is HoYoverse,
# to check that the link still works.

& {
    $ErrorActionPreference = 'Stop'

    # Reads a file the game may still have open.
    function Read-SharedFile($path) {
        $stream = [IO.File]::Open($path, 'Open', 'Read', 'ReadWrite, Delete')
        try {
            $reader = New-Object IO.StreamReader($stream, [Text.Encoding]::UTF8)
            return $reader.ReadToEnd()
        } finally {
            $stream.Dispose()
        }
    }

    try {
        # Set $env:GENSHIN_PATH to the folder containing GenshinImpact_Data if the game isn't found.
        $dataFolders = @()
        if ($env:GENSHIN_PATH) {
            $dataFolders += "$env:GENSHIN_PATH\GenshinImpact_Data", "$env:GENSHIN_PATH\YuanShen_Data"
        }
        $chinaName = [string][char]0x539F + [char]0x795E
        foreach ($name in 'Genshin Impact', $chinaName) {
            foreach ($file in 'output_log.txt', 'output_log.txt.last') {
                $log = "$env:USERPROFILE\AppData\LocalLow\miHoYo\$name\$file"
                if (-not (Test-Path -LiteralPath $log)) { continue }
                $match = [regex]::Match((Read-SharedFile $log), '[A-Z]:[\\/][^"\r\n]*?(GenshinImpact_Data|YuanShen_Data)')
                if ($match.Success) { $dataFolders += $match.Value }
            }
        }

        $caches = $dataFolders | Select-Object -Unique | Where-Object { Test-Path -LiteralPath "$_\webCaches" } |
            ForEach-Object { Get-ChildItem -LiteralPath "$_\webCaches" -Recurse -Filter 'data_2' -File } |
            Where-Object { $_.FullName -like '*Cache_Data*' } | Sort-Object LastWriteTime -Descending
        if (-not $caches) {
            throw "Couldn't find the game's web cache. Open Wish > History in the game on this PC, then run this again."
        }

        foreach ($cache in $caches) {
            $urls = [regex]::Matches((Read-SharedFile $cache.FullName), 'https://[^\s\x00"]+?[?&]authkey=[^\s\x00"]+') |
                ForEach-Object { $_.Value } | Where-Object { $_ -match 'game_biz=hk4e' }
            $tried = @{}
            # The newest entries are at the end of the file.
            foreach ($url in @($urls)[-1..-20]) {
                if (-not $url) { continue }
                $key = [regex]::Match($url, '[?&]authkey=([^&#]+)').Groups[1].Value
                if ($tried[$key]) { continue }
                $tried[$key] = $true

                $region = 'public-operation-hk4e-sg.hoyoverse.com', 'hk4e_global'
                if ($url -match 'game_biz=hk4e_cn') { $region = 'public-operation-hk4e.mihoyo.com', 'hk4e_cn' }
                $link = "https://$($region[0])/gacha_info/api/getGachaLog?authkey_ver=1&sign_type=2&auth_appid=webview_gacha" +
                    "&lang=en-us&game_biz=$($region[1])&authkey=$key&gacha_type=301&page=1&size=5&end_id=0"
                $reply = Invoke-RestMethod -Uri $link -TimeoutSec 15
                if ($reply.retcode -eq 0) {
                    Set-Clipboard -Value $link
                    Write-Host 'Your wish history link is copied. Go back to the website and paste it.' -ForegroundColor Green
                    return
                }
                Start-Sleep -Milliseconds 500
            }
        }
        throw 'Your link has expired. Open Wish > History in the game, wait for it to load, then run this again.'
    } catch {
        Write-Host $_.Exception.Message -ForegroundColor Red
    }
}
