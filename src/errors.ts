/** Base class of every error thrown by this library. */
export class MoonBoardError extends Error {
  static {
    MoonBoardError.prototype.name = 'MoonBoardError';
  }
}

/** A hold, flag or frame is not valid in the MoonBoard protocol. */
export class ProtocolError extends MoonBoardError {
  static {
    ProtocolError.prototype.name = 'ProtocolError';
  }
}

/** No MoonBoard controller was found, or the user did not choose one. */
export class BoardNotFoundError extends MoonBoardError {
  static {
    BoardNotFoundError.prototype.name = 'BoardNotFoundError';
  }
}

/** The device does not offer a protocol that this library speaks. */
export class UnsupportedControllerError extends MoonBoardError {
  static {
    UnsupportedControllerError.prototype.name = 'UnsupportedControllerError';
  }
}

/** The connection could not be made, was lost, or is not open. */
export class BoardConnectionError extends MoonBoardError {
  static {
    BoardConnectionError.prototype.name = 'BoardConnectionError';
  }
}

/** This browser or runtime does not offer Web Bluetooth. */
export class BluetoothUnavailableError extends MoonBoardError {
  static {
    BluetoothUnavailableError.prototype.name = 'BluetoothUnavailableError';
  }
}
