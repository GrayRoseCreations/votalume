param(
  [string]$Congress = "119",
  [string]$InputPath,
  [string]$OutputPath
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($InputPath)) {
  $InputPath = Join-Path $PSScriptRoot "..\data\source\tab20_cd$($Congress)20_zcta520_natl.txt"
}
if ([string]::IsNullOrWhiteSpace($OutputPath)) {
  $OutputPath = Join-Path $PSScriptRoot "..\data\zip-to-district-$Congress.json"
}

# Source: Census 2020 ZCTA-to-congressional-district relationship table.
# https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_cd11920_zcta520_natl.txt
# Keep intersections covering at least 1% of a ZCTA's land area so tiny boundary
# slivers do not create misleading split-ZIP choices. ZCTAs approximate ZIP Codes.
# For another Congress, pass its number and Census relationship table as InputPath.
# The output defaults to data\zip-to-district-{Congress}.json.

if (-not (Test-Path -LiteralPath $InputPath -PathType Leaf)) {
  throw "Census source file not found: $InputPath. Download the relationship table to data\source or pass -InputPath."
}

$header = (Get-Content -LiteralPath $InputPath -TotalCount 1).Split("|")
$districtPattern = "^GEOID_CD$([regex]::Escape($Congress))_20$"
$districtColumn = $header | Where-Object { $_ -match $districtPattern } | Select-Object -First 1
if (-not $districtColumn -or $header -notcontains "GEOID_ZCTA5_20" -or $header -notcontains "AREALAND_PART" -or $header -notcontains "AREALAND_ZCTA5_20") {
  throw "The source file does not contain the expected Census ZCTA and district land-area columns."
}

$stateByFips = @{
  "01"="AL"; "02"="AK"; "04"="AZ"; "05"="AR"; "06"="CA"; "08"="CO"; "09"="CT"; "10"="DE"; "11"="DC"
  "12"="FL"; "13"="GA"; "15"="HI"; "16"="ID"; "17"="IL"; "18"="IN"; "19"="IA"; "20"="KS"; "21"="KY"
  "22"="LA"; "23"="ME"; "24"="MD"; "25"="MA"; "26"="MI"; "27"="MN"; "28"="MS"; "29"="MO"; "30"="MT"
  "31"="NE"; "32"="NV"; "33"="NH"; "34"="NJ"; "35"="NM"; "36"="NY"; "37"="NC"; "38"="ND"; "39"="OH"
  "40"="OK"; "41"="OR"; "42"="PA"; "44"="RI"; "45"="SC"; "46"="SD"; "47"="TN"; "48"="TX"; "49"="UT"
  "50"="VT"; "51"="VA"; "53"="WA"; "54"="WV"; "55"="WI"; "56"="WY"
}

$districtsByZip = @{}
foreach ($row in (Import-Csv -LiteralPath $InputPath -Delimiter "|")) {
  $zip = ([string]$row.GEOID_ZCTA5_20).Trim()
  $districtGEOID = ([string]$row.PSObject.Properties[$districtColumn].Value).Trim()
  if ($zip -notmatch "^\d{5}$" -or $districtGEOID -notmatch "^\d{4}$") { continue }

  $stateFips = $districtGEOID.Substring(0, 2)
  if (-not $stateByFips.ContainsKey($stateFips)) { continue }

  $zctaLand = 0L
  $overlapLand = 0L
  if (-not [long]::TryParse([string]$row.AREALAND_ZCTA5_20, [ref]$zctaLand) -or
      -not [long]::TryParse([string]$row.AREALAND_PART, [ref]$overlapLand) -or
      $zctaLand -le 0 -or $overlapLand -le 0 -or
      ($overlapLand / [double]$zctaLand) -lt 0.01) {
    continue
  }

  $districtNumber = $districtGEOID.Substring(2, 2)
  $districtCode = if ($districtNumber -eq "00") { "AL" } else { [string][int]$districtNumber }
  $code = "$($stateByFips[$stateFips])-$districtCode"
  if (-not $districtsByZip.ContainsKey($zip)) {
    $districtsByZip[$zip] = New-Object "System.Collections.Generic.HashSet[string]"
  }
  [void]$districtsByZip[$zip].Add($code)
}

$zipMap = [ordered]@{}
foreach ($zip in ($districtsByZip.Keys | Sort-Object)) {
  $zipMap[$zip] = @($districtsByZip[$zip] | Sort-Object)
}

$absoluteOutputPath = [System.IO.Path]::GetFullPath($OutputPath)
$outputDirectory = Split-Path -Parent $absoluteOutputPath
if (-not (Test-Path -LiteralPath $outputDirectory)) {
  New-Item -ItemType Directory -Path $outputDirectory | Out-Null
}
$json = ConvertTo-Json -InputObject $zipMap -Depth 3 -Compress
[System.IO.File]::WriteAllText($absoluteOutputPath, $json, (New-Object System.Text.UTF8Encoding($false)))

Write-Output "Wrote $($zipMap.Count) ZIP-to-district entries to $absoluteOutputPath using $districtColumn."
