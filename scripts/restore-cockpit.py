#!/usr/bin/env python3
"""Reproduce the offline Apollo 15 texture restoration from registered crops."""
import argparse
from pathlib import Path

import cv2 as cv
import numpy as np


FILES = (
    "fdai-face", "panel3-face", "panel1-guide", "panel1-monitor", "panel1-rate",
    "panel1-rcs", "switch-bushing", "switch-paddle", "switch-round",
)

# These legends are legible in the closeout/Antares references but too soft in
# the registered crops. Leave the graduations and surrounding hardware intact.
MONITOR_LEGENDS = [(29, 4, 168, 25), (49, 26, 145, 46), (38, 106, 156, 125),
                   (28, 140, 166, 165), (75, 169, 122, 185), (80, 247, 118, 267)]


def fill_between_sides(image, x0, y0, x1, y1):
    """Keep the original bezel profile where a label follows a narrow ledge."""
    left = np.median(image[y0:y1, x0-6:x0], axis=1, keepdims=True)
    right = np.median(image[y0:y1, x1:x1+6], axis=1, keepdims=True)
    weight = np.linspace(0, 1, x1-x0)[None, :, None]
    image[y0:y1, x0:x1] = left * (1-weight) + right * weight


def restore(source, sr, stem):
    color = source[:, :, :3].copy()
    alpha = source[:, :, 3] if source.shape[2] == 4 else None
    if alpha is not None:
        # Extend color under the cut-out edge without letting transparent black
        # bleed into the restored hardware. Its original matte stays separate.
        mask = np.where(alpha == 0, 255, 0).astype(np.uint8)
        color = cv.inpaint(color, mask, 3, cv.INPAINT_TELEA)

    if stem == "fdai-face":
        fill_between_sides(color, 261, 104, 363, 122)
        fill_between_sides(color, 269, 535, 370, 552)
        # Interpolate this vertical recess along the scale, not across the
        # cream stripe, to avoid dragging light pixels under its legend.
        fill_between_sides(color.transpose(1, 0, 2), 250, 521, 406, 537)
    elif stem == "panel1-monitor":
        mask = np.zeros(color.shape[:2], np.uint8)
        for x0, y0, x1, y1 in MONITOR_LEGENDS:
            mask[y0:y1, x0:x1] = 255
        color = cv.inpaint(color, mask, 5, cv.INPAINT_TELEA)

    luma = cv.cvtColor(color, cv.COLOR_BGR2YCrCb)
    luma[:, :, 0] = cv.fastNlMeansDenoising(luma[:, :, 0], None, 2 if alpha is not None else 4, 7, 17)
    color = cv.cvtColor(luma, cv.COLOR_YCrCb2BGR)
    model = sr.upsample(color)
    original = cv.resize(color, (model.shape[1], model.shape[0]), interpolation=cv.INTER_CUBIC)
    # Keep corrections local: the source determines the color and the neural
    # pass contributes edge detail. Limit halos beside fine painted lettering.
    delta = np.clip(model.astype(np.float32) - original, -18, 19)
    restored = np.clip(original + delta * .78, 0, 255).astype(np.uint8)
    tuned = cv.cvtColor(restored, cv.COLOR_BGR2YCrCb)
    light = tuned[:, :, 0].astype(np.float32)
    local = light - cv.GaussianBlur(light, (0, 0), 2.8)
    tuned[:, :, 0] = np.clip(light + np.clip(local * .26, -8, 10), 0, 255).astype(np.uint8)
    result = cv.cvtColor(tuned, cv.COLOR_YCrCb2BGR)
    if alpha is not None:
        matte = cv.resize(alpha, (result.shape[1], result.shape[0]), interpolation=cv.INTER_LINEAR)
        result = np.dstack((result, matte))
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="directory of original registered WebP crops")
    parser.add_argument("output", type=Path, help="directory for restored WebP textures")
    parser.add_argument("model", type=Path, help="path to the FSRCNN x2 TensorFlow model")
    args = parser.parse_args()
    if args.input.resolve() == args.output.resolve():
        parser.error("use separate input and output directories")
    args.output.mkdir(parents=True, exist_ok=True)
    sr = cv.dnn_superres.DnnSuperResImpl_create()
    sr.readModel(str(args.model))
    sr.setModel("fsrcnn", 2)
    for stem in FILES:
        filename = f"{stem}.webp"
        source = cv.imread(str(args.input / filename), cv.IMREAD_UNCHANGED)
        if source is None:
            parser.error(f"input texture {filename} not found")
        restored = restore(source, sr, stem)
        if not cv.imwrite(str(args.output / filename), restored, [cv.IMWRITE_WEBP_QUALITY, 93]):
            parser.error(f"could not write {filename}")


if __name__ == "__main__":
    main()
