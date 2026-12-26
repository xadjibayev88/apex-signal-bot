// Shisha domino toshining Blender'da chizilgan kadrlari (public/ui/pin/yiqil-*.webp va tosh-*.webp).
// Har kadr: [varaqdagi x, y, eni, bo'yi, kadr ichidagi siljish x, y]. Qo'lda tahrirlanmaydi.
export type Kadr = readonly [number, number, number, number, number, number];
/** Kadrlarning yotish burchagi, daraja. */
export const BURCHAK: readonly number[] = [0, 5, 10, 15, 20, 25, 30, 35, 40, 42.5, 45.0, 47.5, 50.0, 52.5, 55.0, 57.5, 60.0, 62.5, 65.0, 67.5, 70.0, 72.5, 75.0, 77.5, 80.0, 85, 90];
export const YIQIL: readonly Kadr[] = [[0, 212, 117, 205, 3, 19], [744, 0, 125, 207, 3, 15], [0, 0, 132, 210, 4, 10], [134, 0, 140, 210, 5, 9], [276, 0, 147, 210, 6, 8], [425, 0, 154, 209, 7, 8], [581, 0, 161, 208, 8, 8], [871, 0, 168, 206, 9, 10], [119, 212, 175, 203, 10, 13], [296, 212, 177, 201, 11, 15], [475, 212, 180, 198, 12, 18], [657, 212, 183, 194, 12, 21], [842, 212, 185, 191, 13, 24], [0, 419, 187, 187, 14, 28], [189, 419, 189, 183, 14, 32], [380, 419, 191, 178, 15, 36], [573, 419, 192, 174, 16, 40], [767, 419, 193, 170, 17, 45], [0, 608, 196, 165, 17, 50], [198, 608, 196, 160, 19, 55], [396, 608, 197, 154, 19, 61], [595, 608, 199, 149, 19, 67], [796, 608, 200, 143, 19, 73], [0, 775, 201, 137, 20, 79], [203, 775, 201, 127, 21, 86], [406, 775, 201, 116, 22, 100], [609, 775, 199, 102, 25, 115]];
/** 0 — bo'sh, 1 — munchoqli, 2–3 — yashil (78°, 90°), 4–5 — qizil (78°, 90°). */
export const TOSH: readonly Kadr[] = [[0, 0, 198, 364, 8, 31], [200, 0, 197, 364, 9, 31], [399, 0, 339, 224, 44, 152], [341, 366, 340, 167, 49, 210], [0, 366, 339, 224, 44, 152], [0, 592, 340, 167, 49, 210]];
/** Varaqlarning aniqligi: bir birlikda (toshning eni) nechta piksel. */
export const YIQIL_PX = 112;
export const TOSH_PX = 198;
/** Toshning pastki orqa qirrasi (aylanish nuqtasi) kadrning chap yuqori burchagidan, birlikda. */
export const LANGAR = [0.63047, 1.82915] as const;
/** Kamera: qator yo'nalishi, tosh eni va balandlikning ekrandagi proyeksiyasi (y — yuqoriga). */
export const QATOR = [0.59342, 0.25140] as const;
export const ENI = [-0.80489, 0.18535] as const;
export const BOYI = 0.94997;
