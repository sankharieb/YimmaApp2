import { Text, View } from "react-native";

import { BrushHairInteractivePilot } from "../../components/interactive-pilot/BrushHairInteractivePilot";

export default function BrushHairInteractivePilotRoute() {
  if (!__DEV__) {
    return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}><Text>This development pilot is not available in production builds.</Text></View>;
  }
  return <BrushHairInteractivePilot />;
}
