/** Potongan kode Python yang tampil di scene. Ini hiasan (contoh neuron sederhana), bukan klaim tentang proyek siapa pun. */
export const CODE_LINES: string[] = [
  'import numpy as np',
  '',
  'class Neuron:',
  '    def __init__(self, n):',
  '        self.w = np.random.randn(n) * 0.1',
  '        self.b = 0.0',
  '',
  '    def forward(self, x):',
  '        z = np.dot(self.w, x) + self.b',
  '        return 1 / (1 + np.exp(-z))',
  '',
  '# dream: AI Engineer',
  'for step in ["python", "ml", "dl", "llm"]:',
  '    print("training ->", step)',
];

export const ORBIT_SNIPPETS: string[][] = [
  CODE_LINES.slice(2, 10),
  CODE_LINES.slice(7, 14),
  ['>>> import torch', '>>> net = Net()', '>>> loss = fit(net)', '>>> loss', '0.0421'],
];
