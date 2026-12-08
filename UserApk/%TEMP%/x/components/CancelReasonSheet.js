import React, { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { BottomSheet, Btn } from "./Kit";
import { useTheme } from "../theme";
export default function CancelReasonSheet({ visible, reasons, noun = "ride", onPick, onClose }) {
  const { colors } = useTheme();
  const [chosen, setChosen] = useState("");
  useEffect(() => {
    if (visible) setChosen("");
  }, [visible]);
  return /* @__PURE__ */ React.createElement(
    BottomSheet,
    {
      visible,
      onClose,
      title: `Why cancel this ${noun}?`,
      footer: /* @__PURE__ */ React.createElement(View, { style: { gap: 8, paddingVertical: 12 } }, /* @__PURE__ */ React.createElement(Btn, { title: `Cancel ${noun}`, disabled: !chosen, onPress: () => onPick(chosen) }), /* @__PURE__ */ React.createElement(Btn, { title: `Keep ${noun}`, outline: true, onPress: onClose }))
    },
    (reasons || []).map((r) => {
      const on = chosen === r;
      return /* @__PURE__ */ React.createElement(
        TouchableOpacity,
        {
          key: r,
          onPress: () => setChosen(r),
          activeOpacity: 0.8,
          accessibilityRole: "radio",
          accessibilityState: { selected: on },
          style: { flexDirection: "row", alignItems: "center", paddingVertical: 14, paddingHorizontal: 16, marginBottom: 8, borderRadius: 14, borderWidth: 1.5, borderColor: on ? colors.primary : colors.border }
        },
        /* @__PURE__ */ React.createElement(View, { style: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? colors.primary : colors.border, alignItems: "center", justifyContent: "center", marginRight: 12 } }, on ? /* @__PURE__ */ React.createElement(View, { style: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary } }) : null),
        /* @__PURE__ */ React.createElement(Text, { style: { flex: 1, fontSize: 15, color: colors.text } }, r)
      );
    })
  );
}
