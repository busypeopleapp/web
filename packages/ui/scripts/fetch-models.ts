import { createHash } from 'node:crypto';
import {
    existsSync,
    mkdirSync,
    readFileSync,
    renameSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * Downloads the machine-learning models the web app bundles but git
 * doesn't keep (they are large): each from its pinned, versioned address,
 * checked against its SHA-256. A file already there and intact is kept.
 * Run by `pnpm generate`.
 */

interface IModel {
    /** Where it goes, from the package's root (gitignored). */
    path: string;
    /** Its SHA-256, hex: a changed or broken download fails. */
    sha256: string;
    url: string;
}

const MODELS: IModel[] = [
    {
        // MediaPipe's short-range face detector (Apache-2.0), to keep the
        // face centered in calls: version 1, float16.
        path: 'src/assets/call-effects/blaze_face_short_range.tflite',
        sha256: 'b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f',
        url: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
    },
    {
        // MediaPipe's multi-class selfie segmentation (Apache-2.0), for call
        // backgrounds: version 1, float32.
        path: 'src/assets/call-effects/selfie_multiclass_256x256.tflite',
        sha256: 'c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0',
        url: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite',
    },
];

const root = join(import.meta.dirname, '..');

const sha256 = (data: Uint8Array) =>
    createHash('sha256').update(data).digest('hex');

async function fetchModel(model: IModel): Promise<void> {
    const target = join(root, model.path);
    if (existsSync(target) && sha256(readFileSync(target)) === model.sha256) {
        process.stdout.write(`   ${model.path}: up to date\n`);
        return;
    }
    process.stdout.write(`   ${model.path}: downloading\n`);
    const res = await fetch(model.url);
    if (!res.ok) {
        throw new Error(`${model.url}: HTTP ${res.status}`);
    }
    const data = new Uint8Array(await res.arrayBuffer());
    const got = sha256(data);
    if (got !== model.sha256) {
        throw new Error(
            `${model.url}: SHA-256 ${got}, expected ${model.sha256}`,
        );
    }
    mkdirSync(dirname(target), { recursive: true });
    // Written aside, then moved: never a half-written model.
    writeFileSync(`${target}.part`, data);
    renameSync(`${target}.part`, target);
}

async function main(): Promise<void> {
    process.stdout.write('>> Fetching the bundled models\n');
    for (const model of MODELS) await fetchModel(model);
}

main().catch((err: unknown) => {
    process.stderr.write(
        `>> ${err instanceof Error ? err.message : String(err)}\n`,
    );
    process.exit(1);
});
