// Prompts come in genres, and they are not interchangeable: a "Cute Cat Village
// 3D Cartoon Scene" prompt is a terrible answer to "my cat stopped eating".
// Tag the obvious visual generators so search can demote them when the ask is
// clearly not about making a picture.

const VIDEO_RE = /(text[- ]to[- ]video|image[- ]to[- ]video|video generation|vertical video|sora\b|veo\b|kling\b|runway\b|storyboard|camera movement|shot list|b-roll)/i;

const IMAGE_RE = /(midjourney|stable diffusion|dall[- ]?e|photorealistic|hyper[- ]?realistic|ultra[ -]detailed|\b8k\b|artstation|aspect ratio|--ar\b|cinematic lighting|octane render|unreal engine|concept art|logo design|poster design|thumbnail|wallpaper|watercolor|line art|pixel art|isometric|3d render|illustration style|image generation|generate an image|draw (a|an|me))/i;

export function genreOf(entry) {
  const hay = `${entry.title || ''} ${(entry.tags || []).join(' ')} ${(entry.prompt || '').slice(0, 800)}`;
  if (VIDEO_RE.test(hay)) return 'video';
  if (IMAGE_RE.test(hay)) return 'image';
  return 'text';
}

/** Does the user's ask point at a visual deliverable? */
export function wantsVisual(queries) {
  return queries.some((q) =>
    /(图片|图像|照片|画一|插画|海报|封面|壁纸|图标|logo|表情包|头像|视频|分镜|截图|image|logo|poster|illustration|wallpaper|thumbnail|cover art|midjourney|dall-e|render)/i.test(q)
  );
}
