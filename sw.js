/* Removes the E-J Success service worker.
 *
 * E-J Success used to run on celianhamon.fr and registered /sw.js for the whole domain, so
 * browsers that visited it still have that worker here. They re-check this URL by themselves,
 * get this version, and it deletes the old page cache and unregisters.
 * The "ejs-offline" database is left alone: it can hold quiz runs that were never synced.
 *
 * Nothing on the portfolio registers this file. Safe to delete around the end of 2027.
 */
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith("ejs-")).map((n) => caches.delete(n)));
      await self.registration.unregister();
    })(),
  );
});
