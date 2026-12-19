/**
 * Uji ringan apakah browser bisa membuat konteks WebGL.
 *
 * Memakai kanvas sekali pakai (bukan kanvas adegan): konteks yang sudah dibuat pada sebuah kanvas
 * tidak bisa diminta ulang dengan atribut lain, sehingga uji pada kanvas adegan akan mengabaikan
 * pengaturan antialias dan daya GPU milik renderer. Konteks uji dilepas segera agar tidak
 * menghabiskan jatah konteks WebGL per halaman.
 *
 * Gunanya: perangkat tanpa WebGL tidak perlu mengunduh berkas adegan 3D, dan konsol tidak
 * dipenuhi error dari three.js. Hasil `true` bukan jaminan, jadi pembuatan renderer tetap dijaga try/catch.
 */
export function hasWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') ?? probe.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
