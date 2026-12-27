import { world, system } from "@minecraft/server";

const trackedDoors = new Map();
const doorTypes = new Set(["minecraft:iron_door", "minecraft:wooden_door"]);

function getHorizontalDirection(player) {
  const rotation = player.getRotation().y;
  const normalized = ((rotation % 360) + 360) % 360;
  if (normalized >= 45 && normalized < 135) return { x: -1, z: 0 };
  if (normalized >= 135 && normalized < 225) return { x: 0, z: 1 };
  if (normalized >= 225 && normalized < 315) return { x: 1, z: 0 };
  return { x: 0, z: -1 };
}

function isDoor(block) {
  return block && doorTypes.has(block.typeId);
}

function findDoorInFront(player) {
  const direction = getHorizontalDirection(player);
  const base = player.location;
  const checks = [1, 2, 3, 4];
  for (const distance of checks) {
    const block = player.dimension.getBlock({
      x: Math.floor(base.x + direction.x * distance),
      y: Math.floor(base.y),
      z: Math.floor(base.z + direction.z * distance)
    });
    if (isDoor(block)) return block;
  }
  return undefined;
}

function setDoorOpen(block, open) {
  if (!isDoor(block)) return;
  const permutation = block.permutation;
  const openProperty = permutation.getProperty("minecraft:open");
  if (openProperty) block.setPermutation(permutation.withProperty("minecraft:open", open));
}

function doorKey(block) {
  return `${block.dimension.id}:${block.location.x},${block.location.y},${block.location.z}`;
}

function closeTrackedDoor(key) {
  const record = trackedDoors.get(key);
  if (!record) return;
  setDoorOpen(record.frontDoor, false);
  setDoorOpen(record.targetDoor, false);
  trackedDoors.delete(key);
}

function updatePlayer(player) {
  const key = player.id;
  const existing = trackedDoors.get(key);
  const currentBlock = player.dimension.getBlock({
    x: Math.floor(player.location.x),
    y: Math.floor(player.location.y),
    z: Math.floor(player.location.z)
  });
  const belowBlock = player.dimension.getBlock({
    x: Math.floor(player.location.x),
    y: Math.floor(player.location.y) - 1,
    z: Math.floor(player.location.z)
  });
  const enteredDoor = isDoor(currentBlock) ? currentBlock : isDoor(belowBlock) ? belowBlock : undefined;

  if (!enteredDoor) {
    if (existing) closeTrackedDoor(key);
    return;
  }

  const targetDoor = findDoorInFront(player);
  if (!targetDoor) {
    if (existing) closeTrackedDoor(key);
    return;
  }

  if (!existing || doorKey(existing.frontDoor) !== doorKey(enteredDoor) || doorKey(existing.targetDoor) !== doorKey(targetDoor)) {
    if (existing) closeTrackedDoor(key);
    setDoorOpen(enteredDoor, true);
    setDoorOpen(targetDoor, true);
    trackedDoors.set(key, { frontDoor: enteredDoor, targetDoor });
  }
}

system.runInterval(() => {
  for (const player of world.getAllPlayers()) updatePlayer(player);
}, 2);

world.afterEvents.playerLeave.subscribe((event) => {
  closeTrackedDoor(event.playerId);
});
