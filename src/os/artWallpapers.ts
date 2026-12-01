/** Painted wallpapers from src/assets/wallpapers/<name>.(webp|png|jpg) (docs/ART_LIST.md §5). Setting id = `art-<name>`. */
export const ART_WALLPAPERS: { id: string; name: string; url: string }[] = Object.entries(
  import.meta.glob('../assets/wallpapers/*.{png,webp,jpg,jpeg}', { eager: true, import: 'default' }) as Record<string, string>,
)
  .map(([path, url]) => {
    const slug = path.split('/').pop()!.replace(/\.[a-z]+$/, '');
    return { id: `art-${slug}`, name: slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()), url };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

export const artWallpaperUrl = (id: string) => ART_WALLPAPERS.find((w) => w.id === id)?.url;
