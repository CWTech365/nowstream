# Redraws the app icons from the shapes in public/favicon.svg (64 x 64 units).
param([string]$Root = (Split-Path $PSScriptRoot))
Add-Type -AssemblyName System.Drawing

function New-RoundedPath([single]$x, [single]$y, [single]$w, [single]$h, [single]$r) {
    $path = New-Object Drawing.Drawing2D.GraphicsPath
    $d = $r * 2
    $path.AddArc($x, $y, $d, $d, 180, 90)
    $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
    $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
    $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    $path
}

function New-Icon([int]$size, [switch]$FullBleed) {
    $bitmap = New-Object Drawing.Bitmap $size, $size
    $g = [Drawing.Graphics]::FromImage($bitmap)
    $g.SmoothingMode = 'AntiAlias'
    $g.PixelOffsetMode = 'HighQuality'
    $navy = [Drawing.ColorTranslator]::FromHtml('#0b2a5c')
    $g.ScaleTransform($size / 64, $size / 64)

    if ($FullBleed) {
        # Phones crop these to their own shape, so keep the drawing central.
        $g.Clear($navy)
        $g.TranslateTransform(32, 32); $g.ScaleTransform(0.8, 0.8); $g.TranslateTransform(-32, -32)
    } else {
        $g.FillPath((New-Object Drawing.SolidBrush $navy), (New-RoundedPath 0 0 64 64 14))
    }

    $pen = New-Object Drawing.Pen ([Drawing.Color]::White), 4
    $pen.StartCap = $pen.EndCap = 'Round'
    $g.DrawPath($pen, (New-RoundedPath 11 16 42 28 5))
    $g.DrawLine($pen, 23, 51, 41, 51)
    $amber = New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml('#fcd34d'))
    $points = [Drawing.PointF[]]@((New-Object Drawing.PointF 27, 23.5), (New-Object Drawing.PointF 27, 36.5), (New-Object Drawing.PointF 38, 30))
    $g.FillPolygon($amber, $points)
    $g.Dispose()
    $bitmap
}

function Get-Png($bitmap) {
    $stream = New-Object IO.MemoryStream
    $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
    , $stream.ToArray()
}

[IO.File]::WriteAllBytes("$Root\public\icons\icon-192.png", (Get-Png (New-Icon 192)))
[IO.File]::WriteAllBytes("$Root\public\icons\icon-512.png", (Get-Png (New-Icon 512)))
[IO.File]::WriteAllBytes("$Root\public\icons\icon-maskable-512.png", (Get-Png (New-Icon 512 -FullBleed)))
[IO.File]::WriteAllBytes("$Root\public\apple-touch-icon.png", (Get-Png (New-Icon 180 -FullBleed)))

# The tile Android TV shows on its home screen.
$banner = New-Object Drawing.Bitmap 320, 180
$g = [Drawing.Graphics]::FromImage($banner)
$g.SmoothingMode = 'AntiAlias'
$g.TextRenderingHint = 'AntiAliasGridFit'
$g.InterpolationMode = 'HighQualityBicubic'
$g.Clear([Drawing.ColorTranslator]::FromHtml('#0b2a5c'))
$g.DrawImage((New-Icon 192), 20, 50, 80, 80)
$font = New-Object Drawing.Font 'Segoe UI Semibold', 34, ([Drawing.GraphicsUnit]::Pixel)
$g.DrawString('NowStream', $font, [Drawing.Brushes]::White, 104, 66)
$g.Dispose()
[IO.File]::WriteAllBytes("$Root\packaging\android\res\drawable-xhdpi\banner.png", (Get-Png $banner))

# An .ico is a small table of contents followed by the PNGs.
$images = @(16, 32, 48, 256 | ForEach-Object { @{ Size = $_; Png = (Get-Png (New-Icon $_)) } })
$out = New-Object IO.MemoryStream
$writer = New-Object IO.BinaryWriter $out
$writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]$images.Count)
$offset = 6 + 16 * $images.Count
foreach ($image in $images) {
    $side = [byte]($image.Size % 256)
    $writer.Write($side); $writer.Write($side); $writer.Write([uint16]0)
    $writer.Write([uint16]1); $writer.Write([uint16]32)
    $writer.Write([uint32]$image.Png.Length); $writer.Write([uint32]$offset)
    $offset += $image.Png.Length
}
foreach ($image in $images) { $writer.Write([byte[]]$image.Png) }
[IO.File]::WriteAllBytes("$Root\public\favicon.ico", $out.ToArray())
