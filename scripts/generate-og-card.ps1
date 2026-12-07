$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing

$repoRoot = Split-Path -Parent $PSScriptRoot
$iconPath = Join-Path $repoRoot "site\icon.png"
$screenshotPath = Join-Path $repoRoot "site\screenshots\night_hud.png"
$outputPath = Join-Path $repoRoot "site\og-card.png"

$width = 1200
$height = 630

function New-RoundedRectPath {
  param(
    [float]$X,
    [float]$Y,
    [float]$Width,
    [float]$Height,
    [float]$Radius
  )
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $diam = $Radius * 2
  $path.AddArc($X, $Y, $diam, $diam, 180, 90)
  $path.AddArc($X + $Width - $diam, $Y, $diam, $diam, 270, 90)
  $path.AddArc($X + $Width - $diam, $Y + $Height - $diam, $diam, $diam, 0, 90)
  $path.AddArc($X, $Y + $Height - $diam, $diam, $diam, 90, 90)
  $path.CloseFigure()
  return $path
}

$bmp = New-Object System.Drawing.Bitmap($width, $height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)

try {
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  # 1. Cozy night gradient backdrop (#0b0e18 -> #18142b)
  $bgRect = New-Object System.Drawing.Rectangle(0, 0, $width, $height)
  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Point(0, 0)),
    (New-Object System.Drawing.Point($width, $height)),
    [System.Drawing.Color]::FromArgb(255, 11, 14, 24),
    [System.Drawing.Color]::FromArgb(255, 24, 20, 43)
  )
  $g.FillRectangle($bgBrush, $bgRect)
  $bgBrush.Dispose()

  # Subtle lavender ambient glow top-left (smooth 3-stop radial fade)
  $lavPath = New-Object System.Drawing.Drawing2D.GraphicsPath
  $lavPath.AddEllipse(-180, -180, 760, 560)
  $lavBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($lavPath)
  $lavBlend = New-Object System.Drawing.Drawing2D.ColorBlend(3)
  $lavBlend.Colors = @(
    [System.Drawing.Color]::FromArgb(0, 159, 142, 255),
    [System.Drawing.Color]::FromArgb(14, 159, 142, 255),
    [System.Drawing.Color]::FromArgb(34, 159, 142, 255)
  )
  $lavBlend.Positions = @(0.0, 0.45, 1.0)
  $lavBrush.InterpolationColors = $lavBlend
  $g.FillPath($lavBrush, $lavPath)
  $lavBrush.Dispose()
  $lavPath.Dispose()

  # Subtle warm amber glow behind the right preview frame (smooth 3-stop radial fade)
  $glowPath = New-Object System.Drawing.Drawing2D.GraphicsPath
  $glowPath.AddEllipse(440, 20, 840, 600)
  $glowBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($glowPath)
  $glowBlend = New-Object System.Drawing.Drawing2D.ColorBlend(3)
  $glowBlend.Colors = @(
    [System.Drawing.Color]::FromArgb(0, 245, 169, 98),
    [System.Drawing.Color]::FromArgb(20, 245, 169, 98),
    [System.Drawing.Color]::FromArgb(52, 245, 169, 98)
  )
  $glowBlend.Positions = @(0.0, 0.5, 1.0)
  $glowBrush.InterpolationColors = $glowBlend
  $g.FillPath($glowBrush, $glowPath)
  $glowBrush.Dispose()
  $glowPath.Dispose()

  # 2. Right column: framed rounded preview of site/screenshots/night_hud.png
  $frameX = 568.0
  $frameY = 155.0
  $frameW = 568.0
  $frameH = 320.0
  $frameRadius = 18.0

  # Soft drop shadow
  for ($i = 4; $i -ge 1; $i--) {
    $spread = $i * 4.0
    $shadowPath = New-RoundedRectPath ($frameX - $spread / 2) ($frameY + 6 + $spread / 2) ($frameW + $spread) ($frameH + $spread) ($frameRadius + 2)
    $shadowBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb((18 - $i * 3), 0, 0, 0))
    $g.FillPath($shadowBrush, $shadowPath)
    $shadowBrush.Dispose()
    $shadowPath.Dispose()
  }

  $shotImg = [System.Drawing.Image]::FromFile($screenshotPath)
  try {
    $framePath = New-RoundedRectPath $frameX $frameY $frameW $frameH $frameRadius
    $prevClip = $g.Clip
    $g.SetClip($framePath)
    $g.DrawImage($shotImg, [float]$frameX, [float]$frameY, [float]$frameW, [float]$frameH)
    $g.Clip = $prevClip

    $borderPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(230, 245, 169, 98), 2.5)
    $g.DrawPath($borderPen, $framePath)
    $borderPen.Dispose()
    $framePath.Dispose()
  } finally {
    $shotImg.Dispose()
  }

  # 3. Left column: icon + title + tagline + badge pill
  $leftX = 64.0
  $iconSize = 74.0
  $iconY = 156.0

  $iconImg = [System.Drawing.Image]::FromFile($iconPath)
  try {
    $iconPathRound = New-RoundedRectPath $leftX $iconY $iconSize $iconSize 16.0
    $prevClip = $g.Clip
    $g.SetClip($iconPathRound)
    $g.DrawImage($iconImg, [float]$leftX, [float]$iconY, [float]$iconSize, [float]$iconSize)
    $g.Clip = $prevClip

    $iconPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(140, 245, 169, 98), 1.5)
    $g.DrawPath($iconPen, $iconPathRound)
    $iconPen.Dispose()
    $iconPathRound.Dispose()
  } finally {
    $iconImg.Dispose()
  }

  $titleFont = New-Object System.Drawing.Font("Segoe UI", 42, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $titleBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 246, 239, 228))
  $g.DrawString("Toca Foco", $titleFont, $titleBrush, ($leftX + $iconSize + 18), ($iconY + 12))
  $titleFont.Dispose()
  $titleBrush.Dispose()

  $taglineFont = New-Object System.Drawing.Font("Segoe UI", 24, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
  $taglineBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 188, 195, 217))
  $taglineRect = New-Object System.Drawing.RectangleF($leftX, 260, 464, 96)
  $g.DrawString("Cozy 3D Lo-Fi Pomodoro & Study Rooms", $taglineFont, $taglineBrush, $taglineRect)
  $taglineFont.Dispose()
  $taglineBrush.Dispose()

  # Badge pill
  $bullet = [char]0x2022
  $badgeText = "Windows Beta $bullet 100% Offline + Salas ao Vivo"
  $badgeFont = New-Object System.Drawing.Font("Segoe UI", 15, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $badgeSize = $g.MeasureString($badgeText, $badgeFont)
  $pillW = [Math]::Ceiling($badgeSize.Width) + 32
  $pillH = 40.0
  $pillY = 368.0
  $pillPath = New-RoundedRectPath $leftX $pillY $pillW $pillH 20.0

  $pillBg = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(36, 245, 169, 98))
  $pillBorder = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(145, 245, 169, 98), 1.5)
  $badgeBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 184, 92))

  $g.FillPath($pillBg, $pillPath)
  $g.DrawPath($pillBorder, $pillPath)
  $g.DrawString($badgeText, $badgeFont, $badgeBrush, ($leftX + 16), ($pillY + 9))

  $pillBg.Dispose()
  $pillBorder.Dispose()
  $badgeBrush.Dispose()
  $badgeFont.Dispose()
  $pillPath.Dispose()

  # Subtle URL footer on left column
  $urlFont = New-Object System.Drawing.Font("Segoe UI", 15, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
  $urlBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 139, 148, 178))
  $g.DrawString("toca-foco.pages.dev", $urlFont, $urlBrush, $leftX, 444)
  $urlFont.Dispose()
  $urlBrush.Dispose()

  $bmp.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
  Write-Output "Generated OG card at $outputPath (${width}x${height})"
} finally {
  $g.Dispose()
  $bmp.Dispose()
}
