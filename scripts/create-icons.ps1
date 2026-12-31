param([string]$Destination = (Join-Path $PSScriptRoot '../web'))
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Path $Destination -Force | Out-Null
foreach ($size in @(192, 512)) {
  $bitmap = [Drawing.Bitmap]::new($size, $size)
  $graphics = [Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.ScaleTransform($size / 512, $size / 512)
  $rectangle = [Drawing.Rectangle]::new(0, 0, 512, 512)
  $gradient = [Drawing.Drawing2D.LinearGradientBrush]::new($rectangle, [Drawing.ColorTranslator]::FromHtml('#18243a'), [Drawing.ColorTranslator]::FromHtml('#6852bf'), 45)
  $graphics.FillRectangle($gradient, $rectangle)
  $glow = [Drawing.Pen]::new([Drawing.Color]::FromArgb(75, 135, 210, 240), 3)
  for ($i = 0; $i -lt 5; $i++) {
    $graphics.DrawArc($glow, (30 + $i * 19), (30 + $i * 19), (452 - $i * 38), (452 - $i * 38), 15, 125)
  }
  $stroke = [Drawing.Pen]::new([Drawing.Color]::FromArgb(250, 246, 255), 36)
  $stroke.StartCap = [Drawing.Drawing2D.LineCap]::Round
  $stroke.EndCap = [Drawing.Drawing2D.LineCap]::Round
  $stroke.LineJoin = [Drawing.Drawing2D.LineJoin]::Round
  $points = [Drawing.PointF[]]@([Drawing.PointF]::new(153, 348), [Drawing.PointF]::new(153, 164), [Drawing.PointF]::new(359, 348), [Drawing.PointF]::new(359, 164))
  $graphics.DrawLines($stroke, $points)
  $bitmap.Save((Join-Path $Destination "icon-$size.png"), [Drawing.Imaging.ImageFormat]::Png)
  $stroke.Dispose(); $glow.Dispose(); $gradient.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
}
