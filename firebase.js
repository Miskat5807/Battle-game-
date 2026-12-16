import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyAl8vGCm5o2fPiTETi5wn8_ascnNASMLmg",
  authDomain: "mistrader-number-battle.firebaseapp.com",
  projectId: "mistrader-number-battle",
  storageBucket: "mistrader-number-battle.firebasestorage.app",
  messagingSenderId: "223044234689",
  appId: "1:223044234689:web:df0c03360c22505fd95340"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const storage = getStorage(app);

export async function ensureFirebaseUser() {
  if (!auth.currentUser) await signInAnonymously(auth);
  return auth.currentUser;
}

export async function uploadProfilePhoto(file) {
  if (!file || !file.type?.startsWith("image/")) {
    throw new Error("Please choose an image file.");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Profile photo must be 5 MB or smaller.");
  }
  const user = await ensureFirebaseUser();
  const extension = (file.name.split(".").pop() || "jpg").replace(/[^a-z0-9]/gi, "").toLowerCase();
  const photoRef = ref(storage, `profilePhotos/${user.uid}/avatar.${extension}`);
  await uploadBytes(photoRef, file, { contentType: file.type });
  return getDownloadURL(photoRef);
}
