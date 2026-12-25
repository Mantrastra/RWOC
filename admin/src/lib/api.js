import api from "./axios";

export const uploadImage = async (file) => {
  const formData = new FormData();
  formData.append("image", file);

  try {
    const res = await api.post("/upload", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      timeout: 65000,
    });
    return res.data.url;
  } catch (error) {
    console.error("Upload failed", error);
    throw error;
  }
};
