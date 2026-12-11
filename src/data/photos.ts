/** Remote sample photos. The card falls back to a plain blush block if a photo cannot load. */
export const photos = {
  cream: 'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=900&q=80',
  skincare: 'https://images.unsplash.com/photo-1611930022073-b7a4ba5fcccd?auto=format&fit=crop&w=900&q=80',
  makeup: 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=900&q=80',
  lipstick: 'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=900&q=80',
  perfume: 'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=900&q=80',
  hair: 'https://images.unsplash.com/photo-1522338242992-e1a54906a8da?auto=format&fit=crop&w=900&q=80',
  body: 'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=900&q=80',
  brushes: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=900&q=80',
};

export const photoChoices: { label: string; url: string }[] = [
  { label: 'Cream', url: photos.cream },
  { label: 'Skincare', url: photos.skincare },
  { label: 'Makeup', url: photos.makeup },
  { label: 'Lipstick', url: photos.lipstick },
  { label: 'Perfume', url: photos.perfume },
  { label: 'Hair', url: photos.hair },
  { label: 'Body', url: photos.body },
  { label: 'Brushes', url: photos.brushes },
];
