import { useBridgeState, type EditorBridge } from "@10play/tentap-editor";
import {
  Bold, ChevronDown, Heading1, Heading2, Highlighter, Italic, List, ListChecks, ListOrdered, Quote, Redo2, Type, Underline, Undo2, type LucideIcon,
} from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { color } from "~/theme";

// The editor's own commands (toggleBold etc.) are added by TenTap's bridges at runtime.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Commands = any;

function Btn({ icon: Icon, label, active, onPress }: { icon: LucideIcon; label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: active ? color.inverse : pressed ? color.sunken : "transparent" })}
    >
      <Icon size={20} color={active ? color.onInverse : color.ink} strokeWidth={1.75} />
    </Pressable>
  );
}

/**
 * Figma editor toolbar, sitting on the keyboard: Aa opens text formatting,
 * then checklist, lists, undo/redo, and a button to put the keyboard away.
 */
export function EditorToolbar({ editor }: { editor: EditorBridge }) {
  const s = useBridgeState(editor) as Commands;
  const e = editor as Commands;
  const [formats, setFormats] = useState(false);
  if (!s.isFocused) return null;
  return (
    <View style={{ backgroundColor: color.surface, borderTopWidth: 1, borderTopColor: color.hairline, paddingHorizontal: 12, paddingVertical: 6, flexDirection: "row", alignItems: "center" }}>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, alignItems: "center" }} style={{ flex: 1 }}>
        <Btn icon={Type} label="Text formatting" active={formats} onPress={() => setFormats((f) => !f)} />
        {formats ? (
          <>
            <Btn icon={Heading1} label="Heading" active={s.headingLevel === 2} onPress={() => e.toggleHeading(2)} />
            <Btn icon={Heading2} label="Subheading" active={s.headingLevel === 3} onPress={() => e.toggleHeading(3)} />
            <Btn icon={Bold} label="Bold" active={s.isBoldActive} onPress={() => e.toggleBold()} />
            <Btn icon={Italic} label="Italic" active={s.isItalicActive} onPress={() => e.toggleItalic()} />
            <Btn icon={Underline} label="Underline" active={s.isUnderlineActive} onPress={() => e.toggleUnderline()} />
            <Btn icon={Highlighter} label="Highlight" active={!!s.activeHighlight} onPress={() => e.toggleHighlight("#fff3b0")} />
            <Btn icon={Quote} label="Quote" active={s.isBlockquoteActive} onPress={() => e.toggleBlockquote()} />
          </>
        ) : (
          <>
            <Btn icon={ListChecks} label="Checklist" active={s.isTaskListActive} onPress={() => e.toggleTaskList()} />
            <Btn icon={List} label="Bulleted list" active={s.isBulletListActive} onPress={() => e.toggleBulletList()} />
            <Btn icon={ListOrdered} label="Numbered list" active={s.isOrderedListActive} onPress={() => e.toggleOrderedList()} />
            <Btn icon={Undo2} label="Undo" onPress={() => e.undo()} />
            <Btn icon={Redo2} label="Redo" onPress={() => e.redo()} />
          </>
        )}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hide keyboard"
        onPress={() => e.blur()}
        style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: color.hairline, alignItems: "center", justifyContent: "center", marginLeft: 8 }}
      >
        <ChevronDown size={18} color={color.ink} />
      </Pressable>
    </View>
  );
}
