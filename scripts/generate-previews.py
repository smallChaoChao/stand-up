"""Generate small gallery previews; full-resolution artwork remains in assets/bg."""
from pathlib import Path
import subprocess
root = Path(__file__).resolve().parent.parent
target = root / 'assets/background-previews'
target.mkdir(parents=True, exist_ok=True)
for index in range(1, 13):
    subprocess.run(['sips', '-Z', '640', '-s', 'format', 'jpeg', '-s', 'formatOptions', '90',
                    str(root / 'assets/bg' / (str(index) + '.png')), '--out', str(target / (str(index) + '.jpg'))], check=True, capture_output=True)
print('Generated 12 reminder gallery previews.')
