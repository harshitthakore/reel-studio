# Offline text-to-speech with the voices built into Windows.
# Writes a WAV plus a JSON list of word start times so captions stay in sync.
param(
  [string]$TextFile,
  [string]$OutWav,
  [string]$EventsFile,
  [string]$Voice = '',
  [int]$Rate = 0,
  [switch]$ListVoices
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech

if ($ListVoices) {
  $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $s.GetInstalledVoices() | Where-Object Enabled | ForEach-Object { $_.VoiceInfo.Name }
  $s.Dispose()
  exit 0
}

Add-Type -ReferencedAssemblies System.Speech -TypeDefinition @'
using System.Collections.Generic;
using System.Globalization;
using System.Speech.Synthesis;
public static class Narrator {
  public static string[] Speak(string text, string wav, string voice, int rate) {
    var words = new List<string>();
    using (var synth = new SpeechSynthesizer()) {
      if (voice.Length > 0) synth.SelectVoice(voice);
      synth.Rate = rate;
      synth.SetOutputToWaveFile(wav);
      synth.SpeakProgress += (o, e) => words.Add(
        e.CharacterPosition + "," + e.AudioPosition.TotalSeconds.ToString("F3", CultureInfo.InvariantCulture));
      synth.Speak(text);
    }
    return words.ToArray();
  }
}
'@

$text = (Get-Content -LiteralPath $TextFile -Raw -Encoding UTF8).Trim()
$events = [Narrator]::Speak($text, $OutWav, $Voice, $Rate)
Set-Content -LiteralPath $EventsFile -Value ($events -join "`n") -Encoding ascii
