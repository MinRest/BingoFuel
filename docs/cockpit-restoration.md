# Cockpit texture restoration

The trainer uses registered crops from the [Apollo 15 Falcon closeout photos](https://www.apollojournals.org/alsj/a15/a15LMCloseOutPhotos.html), NASA negatives scanned by Paul Fjeld. The reference photos in the trainer are untouched by the restoration pass. Use the [Antares FDAI photograph](https://www.apollojournals.org/alsj/alsj-FDAI.html) as a visual reference only.

The build-time pass denoises and upscales the already-registered crops with the [FSRCNN ×2 model](https://github.com/Saafke/FSRCNN_Tensorflow/blob/master/models/FSRCNN_x2.pb) and blends its edge detail into a normal resize. The switch masks are upscaled separately. FDAI rate legends and Panel 1 monitor legends are traced over their original locations; the scale graduations, warnings, photo geometry, and switch positions are unchanged. The renderer adds lighting to the simulated ball and moving switch hardware. No model or remote image service is needed to run the trainer.

To reproduce the textures, take the input WebPs from `img/` at commit `0adf5cb` (before the restoration). With Python, NumPy, and `opencv-contrib-python-headless<5` installed, run:

```sh
python3 scripts/restore-cockpit.py /path/to/original/img /path/to/restored/img /path/to/FSRCNN_x2.pb
```

The model file used here has SHA-256 `366b33f0084c7b3f2bf6724f0a2c77bca94fcec9d7b6d72389d330073b380d5c`. Keep the logical plate dimensions in `js/panels.js` and coordinates in `js/fdai.js` unchanged when adjusting image resolution. Bump the service worker cache when publishing new textures.
