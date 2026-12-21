import {
  type PluginClientContext,
  type PluginNewWorkspaceItemProps,
  type PluginScreenProps,
  useNewWorkspace,
  usePaseo,
  useProjects,
  useWorkspaceLayout,
} from "@getpaseo/plugin/client";
import { Icon, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, Text, View } from "react-native";
import { createOnce, screenId, showExplorer } from "./client/workspace";
import { hasWorktreePicker } from "./client/web";
import { placeFirst } from "./client/field-order";

function CreateButton({
  client,
  theme,
  layout,
}: PluginNewWorkspaceItemProps & { client: PluginClientContext }) {
  const { host, project, isolation } = useNewWorkspace();
  const paseo = usePaseo();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const selected = useProjects({ hosts: [host.id] }).find((ref) => ref.id === project?.id);
  const anchor = useRef<View>(null);
  const restore = useRef<(() => void) | undefined>(undefined);
  const visible = !!project && isolation === "local";
  useLayoutEffect(
    () => () => {
      restore.current?.();
      restore.current = undefined;
    },
    [visible, layout.compact],
  );

  function arrangeNativeFields() {
    restore.current?.();
    restore.current = placeFirst(anchor.current, layout.compact);
  }
  const create = useMemo(
    () =>
      selected &&
      createOnce(paseo.projects.ref(selected), (workspaceId) => {
        // The user may have left the form or switched hosts during creation.
        if (anchor.current) client.openScreen({ screenId, params: { workspaceId } });
      }),
    [client, paseo, selected],
  );

  if (!visible) return null;
  const title = Platform.OS === "web" ? "创建空工作区" : "在项目目录创建空工作区";
  async function onPress() {
    if (!create || busy) return;
    if (hasWorktreePicker(anchor.current)) {
      toast.show("请先选择「项目目录」再创建空工作区", { variant: "info" });
      return;
    }
    setBusy(true);
    try {
      await create();
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "无法创建空工作区", { variant: "error" });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Pressable
      ref={anchor}
      onLayout={Platform.OS === "web" ? undefined : arrangeNativeFields}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ busy, disabled: !create || busy }}
      disabled={!create || busy}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
        ...(Platform.OS === "web" ? { order: -1 } : {}),
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-start",
        gap: layout.compact ? 6 : 5,
        minHeight: layout.compact ? 56 : 30,
        paddingHorizontal: layout.compact ? 12 : 10,
        borderRadius: 9,
        backgroundColor: pressed || hovered ? theme.colors.surface2 : theme.colors.surface1,
        opacity: create ? 1 : 0.55,
      })}
    >
      <View style={{ width: layout.compact ? 20 : 16, alignItems: "center" }}>
        {busy ? (
          <ActivityIndicator color={theme.colors.foregroundMuted} />
        ) : (
          <Icon name="Plus" size={16} color={theme.colors.foreground} />
        )}
      </View>
      <Text
        numberOfLines={1}
        style={{ fontSize: theme.fontSize?.base ?? 14, color: theme.colors.foreground }}
      >
        {busy ? "创建中…" : title}
      </Text>
    </Pressable>
  );
}

// New workspace items have no navigation handle. This screen only reveals the
// already-created workspace. Reloading it can never create a second workspace.
function OpenWorkspace({ params, navigation, theme, layout }: PluginScreenProps) {
  const id = params.workspaceId;
  const workspace = useWorkspaceLayout(id);
  const ready = useWorkspaceLayout(id, (state) => state.panes.length > 0);
  const opened = useRef(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!navigation || opened.current) return;
    // Creation can finish before the host sends the initial layout. Fall back
    // to native navigation if that update is delayed.
    const timer = setTimeout(
      () => {
        opened.current = true;
        if (ready && !layout.compact) {
          try {
            showExplorer(workspace);
          } catch (error) {
            console.warn("Cannot open Explorer", String(error));
          }
        }
        try {
          navigation.openWorkspace({ workspaceId: id });
        } catch {
          setFailed(true);
        }
      },
      ready ? 40 : 3500,
    );
    return () => clearTimeout(timer);
  }, [id, navigation, workspace, ready, layout.compact]);

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: theme.colors.surface0,
      }}
    >
      {!navigation || failed ? (
        <Text style={{ color: theme.colors.foreground, fontSize: theme.fontSize?.base ?? 14 }}>
          工作区已创建，请从左侧栏打开。
        </Text>
      ) : (
        <ActivityIndicator color={theme.colors.foregroundMuted} />
      )}
    </View>
  );
}

export default function contribute(client: PluginClientContext) {
  const screen = client.addScreen({ id: screenId, title: "打开工作区", Component: OpenWorkspace });
  const button = client.addNewWorkspaceItem({
    id: "create-empty-workspace",
    Component: (props) => <CreateButton {...props} client={client} />,
  });
  return () => {
    button();
    screen();
  };
}
