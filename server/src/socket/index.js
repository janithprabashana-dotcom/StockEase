let io = null;

function setIO(instance) {
  io = instance;
}

function emitToStaff(event, payload) {
  if (io) io.to('staff').emit(event, payload);
}

module.exports = { setIO, emitToStaff };
