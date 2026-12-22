export const hallOfFameMembers = [
  {
    "id": "camera-kings",
    "name": "Camera Kings",
    "image": "/camera-kings.jpg"
  },
  {
    "id": "womanmarine1",
    "name": "WomanMarine1",
    "image": "/womanmarine1.jpg"
  },
  {
    "id": "jacob-noah-gaines",
    "name": "Jacob Noah Gaines",
    "image": "/jacon-noah-gaines.jpg"
  },
  {
    "id": "iaana-smalls",
    "name": "Iaana Smalls",
    "image": "/iaana-smalls.jpg"
  },
  {
    "id": "dominicg",
    "name": "$DominicG",
    "image": "/doninicg.jpg"
  },
  {
    "id": "cheffi-minaj",
    "name": "Cheffi Minaj",
    "image": "/cheffi-minaj.jpg"
  },
  {
    "id": "jr-neal",
    "name": "JR Neal",
    "image": "/jr.jpg"
  }
] as const;

export function legacyAchievementImage(id: string) {
  return hallOfFameMembers.find(member => member.id === id)?.image || "";
}
