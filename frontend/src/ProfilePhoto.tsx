import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Profile } from "@careerforge/types";
import { api, explain } from "./services/api";

export function ProfilePhoto({ profile }: { profile: Profile }) {
  const client = useQueryClient();
  const [url, setUrl] = useState("");
  const photo = useQuery({
    queryKey: ["profile-photo"],
    enabled: !!profile.hasPhoto,
    queryFn: async () =>
      (await api.get<Blob>("/users/me/photo", { responseType: "blob" })).data,
  });
  useEffect(() => {
    if (!profile.hasPhoto || !photo.data) return;
    const imageUrl = URL.createObjectURL(photo.data);
    setUrl(imageUrl);
    return () => URL.revokeObjectURL(imageUrl);
  }, [photo.data, profile.hasPhoto]);
  const update = useMutation({
    mutationFn: async (file: File | null) => {
      if (!file) {
        await api.delete("/users/me/photo");
        return false;
      }
      const body = new FormData();
      body.set("photo", file);
      await api.put("/users/me/photo", body);
      return true;
    },
    onSuccess: async (hasPhoto) => {
      client.setQueryData(["profile"], { ...profile, hasPhoto });
      await client.invalidateQueries({ queryKey: ["profile-photo"] });
    },
  });
  return (
    <div className="profile-photo">
      {profile.hasPhoto && url && (
        <img src={url} alt="Your profile photo" width="72" height="72" />
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const file = new FormData(form).get("photo");
          if (file instanceof File && file.size)
            update.mutate(file, { onSuccess: () => form.reset() });
        }}
      >
        <label>
          Profile photo
          <input
            name="photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            required
          />
        </label>
        <p>JPEG, PNG, or WebP. Maximum 1 MB.</p>
        <div className="photo-actions">
          <button disabled={update.isPending}>Upload photo</button>
          {profile.hasPhoto && (
            <button
              type="button"
              className="secondary"
              disabled={update.isPending}
              onClick={() => update.mutate(null)}
            >
              Remove photo
            </button>
          )}
        </div>
      </form>
      {update.error && <p role="alert">{explain(update.error)}</p>}
      {photo.isError && profile.hasPhoto && (
        <p role="alert">Profile photo could not be loaded.</p>
      )}
    </div>
  );
}
