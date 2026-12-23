# Question window of Hudini. Texts arrive through environment variables; prints the index of the chosen button.
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$labels = $env:HUDINI_BUTTONS -split '\|'
$form = New-Object System.Windows.Forms.Form -Property @{
  Text = $env:HUDINI_TITLE; TopMost = $true; StartPosition = 'CenterScreen'; FormBorderStyle = 'FixedDialog'
  MaximizeBox = $false; MinimizeBox = $false; AutoSize = $true; AutoSizeMode = 'GrowAndShrink'; Padding = 14
  Font = New-Object System.Drawing.Font('Segoe UI', 10); AutoScaleMode = 'Dpi'
}
$col = New-Object System.Windows.Forms.FlowLayoutPanel -Property @{ FlowDirection = 'TopDown'; AutoSize = $true; WrapContents = $false }
$text = New-Object System.Windows.Forms.Label -Property @{ Text = $env:HUDINI_TEXT; UseMnemonic = $false; AutoSize = $true; MaximumSize = '520,0'; Margin = '3,3,3,14' }
$row = New-Object System.Windows.Forms.FlowLayoutPanel -Property @{ AutoSize = $true; WrapContents = $false }
$script:choice = $labels.Count - 1
for ($i = 0; $i -lt $labels.Count; $i++) {
  # no default button and no focus: typing in the terminal while the window opens must not answer by mistake
  $b = New-Object System.Windows.Forms.Button -Property @{ Text = $labels[$i]; Tag = $i; AutoSize = $true; Padding = '6,3,6,3'; TabStop = $false }
  $b.Add_Click({ $script:choice = $this.Tag; $form.Close() })
  $row.Controls.Add($b)
}
$col.Controls.Add($text); $col.Controls.Add($row); $form.Controls.Add($col)
# the console is started hidden and Windows applies that to the first window shown as well: showing it a second time makes it visible
$script:again = $true
$form.Add_Shown({ if ($script:again) { $script:again = $false; $form.Hide(); $form.Show() }; $form.ActiveControl = $null })
[System.Windows.Forms.Application]::Run($form)
[Console]::Out.Write($script:choice)
