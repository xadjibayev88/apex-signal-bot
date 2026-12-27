// Docker yig'ilishida: Gapiring Edge v2 modelini olib, har faylni SHA-256 bilan tekshiradi. node fetch.mjs <papka>
// Olinmasa yig'ilish to'xtamaydi: ilova o'zbekcha server ovozisiz (avvalgidek) ishlayveradi.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
const COMMIT = 'c88756211f4a840be0f4435049795c9fb1a4b47e';
const FILES = {
  "bundle.json": "f11272898d253ddb89bb89504c4a6460e2671ee0cd3b9ef5645fe2c455f2464f",
  "tokenizer.json": "7f210615ab309434b398f8b0323d68215b244ecca692a81652ea0c67cd1c2b44",
  "text_conditioner_int8.onnx": "0e2b36275200e0ec547dd45638b08b01faad01aa8f2d0ec52214f51a76d0eda1",
  "flow_lm_main_int8.onnx": "a5af4e0e4a4126b449179737209a38140ce2fb15d2810d98f90162c439dc0d75",
  "flow_lm_flow_int8.onnx": "7baffd61cf0e6e75995756526749e09c1a751aa6b254ca031c5c677408cc4703",
  "mimi_decoder_int8.onnx": "7008df92f364372980819258bae820427ffb7ec6cf8c5b5f61e7be69e76a2af6",
  "voices/f1.bin": "194afc40c3242ba672fde4913fef68379db53ef2ad7a7ec6321f4cac93fc7668",
  "voices/m1.bin": "d0414c245e37d8a03d8a4a797485aad28a7b02cb88b915cdbaf42be923f7b759"
};
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'uz-'));
try {
  const r = await fetch(`https://codeload.github.com/Islomov49/gapiring-ios/tar.gz/${COMMIT}`, { signal: AbortSignal.timeout(240_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  writeFileSync(join(tmp, 'm.tgz'), Buffer.from(await r.arrayBuffer()));
  execFileSync('tar', ['xzf', join(tmp, 'm.tgz'), '-C', tmp, '--strip-components=1']);
  for (const [name, sha] of Object.entries(FILES)) {
    const src = join(tmp, 'Sources/Gapiring/Model', name);
    if (createHash('sha256').update(readFileSync(src)).digest('hex') !== sha) throw new Error(`${name}: SHA-256 mos emas`);
    mkdirSync(dirname(join(out, name)), { recursive: true });
    cpSync(src, join(out, name));
  }
  console.log("O'zbekcha ovoz modeli tayyor");
} catch (e) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  console.warn(`O'zbekcha ovoz modeli olinmadi: ${e.message}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
