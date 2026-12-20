// Start browser cache warming while the Home page is loading.
if (location.protocol === 'http:' || location.protocol === 'https:') {
  const previewDirectory = '/assets/ships/ship_preview/';
  const options = { priority: 'low' };
  void fetch(previewDirectory + 'startup-assets.json', options).then(async response => {
    if (!response.ok) return;
    // The preview requests its lighting and shaders as needed. Warm the engine
    // scripts first so the rest of the assets don't compete with Home or a hull.
    const files = await response.json();
    await Promise.allSettled(files.map(async file => {
      const asset = await fetch(previewDirectory + file, options);
      if (asset.ok) await asset.body?.pipeTo(new WritableStream());
    }));
  }).catch(() => {});
}
