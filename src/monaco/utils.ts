import {
  type Uri,
  editor,
  KeyCode,
  KeyMod,
  languages,
} from 'monaco-editor-core'
import type { Store } from '../store'
import { js } from './language-configs'

export function getOrCreateModel(
  uri: Uri,
  lang: string | undefined,
  value: string,
) {
  const model = editor.getModel(uri)
  if (model) {
    model.setValue(value)
    return model
  }
  return editor.createModel(value, lang, uri)
}

export function registerVueCommentShortcut(
  instance: editor.IStandaloneCodeEditor,
  store: Store,
) {
  const action = instance.addAction({
    id: 'vue.toggleLineComment',
    label: 'Toggle Vue Line Comment',
    precondition: 'editorLangId == vue && !editorReadonly',
    keybindingContext: 'editorTextFocus',
    keybindings: [KeyMod.CtrlCmd | KeyCode.Slash],
    run(editor) {
      const model = editor.getModel()
      const selections = editor.getSelections()
      if (!model || !selections) return

      // Shiki reports the whole SFC as Vue, including embedded scripts.
      const { descriptor } = store.compiler.parse(model.getValue(), {
        sourceMap: false,
        ignoreEmpty: false,
      })
      const scripts = [descriptor.script, descriptor.scriptSetup]
      const inScript = selections.every(
        ({ startLineNumber, endLineNumber, endColumn }) => {
          // Monaco skips the last line if a selection ends at column one.
          const lastLine =
            endColumn === 1 && endLineNumber > startLineNumber
              ? endLineNumber - 1
              : endLineNumber
          return scripts.some(
            (block) =>
              block &&
              (!block.lang || /^[jt]sx?$/.test(block.lang)) &&
              startLineNumber > block.loc.start.line &&
              lastLine < block.loc.end.line,
          )
        },
      )

      // Scope the override to Monaco's synchronous edit so it still handles
      // indentation, cursor positions and undo, then restore Vue comments.
      const config = inScript
        ? languages.setLanguageConfiguration('vue', { comments: js.comments })
        : undefined
      try {
        editor.trigger('keyboard', 'editor.action.commentLine', null)
      } finally {
        config?.dispose()
      }
    },
  })
  instance.onDidDispose(() => action.dispose())
}
