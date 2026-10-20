# ComfyUI workflows

`node cli.js generate <project> --provider comfyui --workflow <file>` sends any workflow exported with
**Save (API format)** to your local ComfyUI (default `http://127.0.0.1:8188`, override with `COMFYUI_URL`).

Put placeholders into node inputs; they are replaced per job (whole-value placeholders become numbers):

| Placeholder | Value |
|---|---|
| `{{prompt}}` / `{{negative}}` | `--prompt` / `--negative` |
| `{{width}}` / `{{height}}` | from `--aspect` (≈1 MP for images, ≈832×480 for video) |
| `{{seed}}` | `--seed` or random, +1 per extra image |
| `{{frames}}` / `{{fps}}` | from `--duration` (default 5 s × 16 fps + 1) |
| `{{image}}` | the uploaded `--image` (use it in a `LoadImage` node) |

- `sdxl-txt2img.api.json`: a minimal SDXL text-to-image graph. It needs `sd_xl_base_1.0.safetensors` in `models/checkpoints`.
- **Video:** export your own Wan 2.x, LTX-Video or HunyuanVideo graph the same way, using `{{frames}}`, `{{fps}}` and `{{image}}` for image-to-video. Outputs from `SaveImage`, `SaveAnimatedWEBP`, `VHS_VideoCombine` (gifs/videos) and `SaveVideo` are all downloaded.
