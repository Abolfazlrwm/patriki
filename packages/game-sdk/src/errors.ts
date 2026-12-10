/** Base class for errors thrown by the Game SDK. `code` is stable and machine-readable. */
export class GameSdkError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

/** Invalid or unsupported serialized data (snapshots, replays, game states). */
export class SerializationError extends GameSdkError {
  constructor(message: string) {
    super('serialization.invalid', message);
  }
}

/** A session cannot be created or restored with the given input. */
export class SessionSetupError extends GameSdkError {}
