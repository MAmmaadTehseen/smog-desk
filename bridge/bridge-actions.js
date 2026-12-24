// The actions other agent sites may call. They run in a hidden frame on this site's own
// origin, which has no page, so only the reads are here. Everything they return is already
// public on the page, so every site may call them.
import { AirData } from "../js/air-data.js";
import { Desk } from "../js/desk.js";
import { DeskTools } from "../js/desk-tools.js";

class BridgeActions {
  static async desk() {
    return new Desk(await AirData.load());
  }

  static registerActions(actions) {
    for (const definition of DeskTools.reads(BridgeActions.desk)) {
      actions.register({ ...definition, availability: "bridge", callerOrigins: ["*"] });
    }
  }
}

export const registerActions = BridgeActions.registerActions;
