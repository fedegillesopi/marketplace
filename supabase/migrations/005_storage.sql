-- Create storage bucket for listing images
INSERT INTO storage.buckets (id, name, public, avif_autodetection)
VALUES ('listing-images', 'listing-images', true, false)
ON CONFLICT (id) DO NOTHING;

-- Allow public access to listing images
CREATE POLICY "Public can view listing images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'listing-images');

-- Allow authenticated users to upload listing images
CREATE POLICY "Authenticated users can upload listing images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'listing-images'
    AND auth.role() = 'authenticated'
  );

-- Allow users to update their own images
CREATE POLICY "Users can update their listing images"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'listing-images'
    AND auth.uid() = owner
  );

-- Allow users to delete their own images
CREATE POLICY "Users can delete their listing images"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'listing-images'
    AND auth.uid() = owner
  );
