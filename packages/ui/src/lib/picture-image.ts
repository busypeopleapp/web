import {
    cropArea,
    type ICropView,
    isAnimatedGif,
    type PictureFileProblem,
    pictureFileProblem,
    type PictureImageProblem,
    pictureImageProblem,
} from '@busypeople/lib/members/pictures';

/** A picked file, read: its image, or why it can't be a picture. */
export type ReadPicture =
    | { bitmap: ImageBitmap; problem?: undefined }
    | {
          bitmap?: undefined;
          problem: PictureFileProblem | PictureImageProblem | 'unreadable';
      };

/**
 * Reads a picked file as a picture to crop: its type and weight, then its
 * image (not animated, big enough).
 */
export async function readPicture(file: File): Promise<ReadPicture> {
    const fileProblem = pictureFileProblem(file);
    if (fileProblem) return { problem: fileProblem };
    const animated =
        file.type === 'image/gif' &&
        isAnimatedGif(new Uint8Array(await file.arrayBuffer()));
    let bitmap: ImageBitmap;
    try {
        bitmap = await createImageBitmap(file);
    } catch {
        return { problem: 'unreadable' };
    }
    const problem = pictureImageProblem({
        animated,
        height: bitmap.height,
        width: bitmap.width,
    });
    if (problem) {
        bitmap.close();
        return { problem };
    }
    return { bitmap };
}

/** Whether any pixel is see-through (then exported as PNG). */
function hasTransparency(context: CanvasRenderingContext2D, side: number) {
    const { data } = context.getImageData(0, 0, side, side);
    for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 255) return true;
    }
    return false;
}

/**
 * The square the cropper shows, as the file to upload: `exportSide` px
 * (512 when the source allows), JPEG at 0.9, or PNG when transparent.
 */
export async function exportPicture(
    bitmap: ImageBitmap,
    view: ICropView,
): Promise<Blob> {
    const area = cropArea(view);
    const side = area.exportSide;
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('no canvas');
    context.imageSmoothingQuality = 'high';
    context.drawImage(
        bitmap,
        area.x,
        area.y,
        area.side,
        area.side,
        0,
        0,
        side,
        side,
    );
    const png = hasTransparency(context, side);
    const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, png ? 'image/png' : 'image/jpeg', 0.9),
    );
    if (!blob) throw new Error('the picture could not be exported');
    return blob;
}
