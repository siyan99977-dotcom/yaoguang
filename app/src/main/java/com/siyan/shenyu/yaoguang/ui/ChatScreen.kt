package com.siyan.shenyu.yaoguang.ui

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.siyan.shenyu.yaoguang.data.Effort
import com.siyan.shenyu.yaoguang.data.Settings
import com.siyan.shenyu.yaoguang.data.ThemeMode
import com.siyan.shenyu.yaoguang.ui.theme.DsColors
import com.siyan.shenyu.yaoguang.ui.theme.LocalDsColors
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun ChatScreen(vm: ChatViewModel = viewModel()) {
    val colors = LocalDsColors.current
    var input by rememberSaveable { mutableStateOf("") }
    var showSettings by rememberSaveable { mutableStateOf(false) }
    var showModelMenu by remember { mutableStateOf(false) }
    val listState = rememberLazyListState()
    val last = vm.messages.lastOrNull()

    LaunchedEffect(vm.messages.size, last?.content?.length, last?.reasoning?.length) {
        if (vm.messages.isNotEmpty()) listState.scrollToItem(vm.messages.lastIndex)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bgBase)
            .windowInsetsPadding(WindowInsets.safeDrawing)
            .imePadding(),
    ) {
        TopBar(
            dark = colors.isDark,
            onToggleTheme = { vm.toggleTheme(colors.isDark) },
            onSettings = { showSettings = true },
        )

        Box(Modifier.weight(1f).fillMaxWidth()) {
            if (vm.messages.isEmpty()) {
                Welcome(vm.greeting)
            } else {
                LazyColumn(
                    state = listState,
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(18.dp),
                ) {
                    itemsIndexed(vm.messages) { index, message ->
                        MessageRow(index, message)
                    }
                }
            }
        }

        vm.error?.let { message ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 4.dp)
                    .background(colors.error.copy(alpha = 0.10f), RoundedCornerShape(12.dp))
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = message,
                    color = colors.error,
                    fontSize = 13.sp,
                    lineHeight = 19.sp,
                    modifier = Modifier.weight(1f),
                )
                Text(
                    text = "关闭",
                    color = colors.error,
                    fontSize = 13.sp,
                    modifier = Modifier
                        .clickable { vm.dismissError() }
                        .padding(start = 12.dp),
                )
            }
        }

        ChatInputCard(
            value = input,
            onValueChange = { input = it },
            thinking = vm.settings.thinkingEnabled,
            onToggleThinking = vm::toggleThinking,
            model = vm.settings.model,
            modelMenuExpanded = showModelMenu,
            onModelMenuChange = { showModelMenu = it },
            onPickModel = { model ->
                vm.setModel(model)
                showModelMenu = false
            },
            onCustomModel = {
                showModelMenu = false
                showSettings = true
            },
            sending = vm.sending,
            onSend = {
                vm.send(input)
                input = ""
            },
            onStop = vm::stop,
        )

        Text(
            text = "内容由 AI 生成，请仔细甄别",
            color = colors.labelTertiary,
            fontSize = 11.sp,
            lineHeight = 16.sp,
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 2.dp, bottom = 6.dp),
            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
        )
    }

    if (showSettings) {
        SettingsDialog(
            current = vm.settings,
            onDismiss = { showSettings = false },
            onSave = {
                vm.updateSettings(it)
                showSettings = false
            },
        )
    }
}

@Composable
private fun TopBar(dark: Boolean, onToggleTheme: () -> Unit, onSettings: () -> Unit) {
    val colors = LocalDsColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(52.dp)
            .padding(start = 18.dp, end = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = "瑶光",
            color = colors.labelPrimary,
            fontSize = 17.sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 1.sp,
        )
        Spacer(Modifier.weight(1f))
        IconButton(onClick = onToggleTheme) {
            ThemeGlyph(dark = dark)
        }
        IconButton(onClick = onSettings) {
            Icon(
                imageVector = Icons.Filled.Settings,
                contentDescription = "设置",
                tint = colors.labelSecondary,
                modifier = Modifier.size(20.dp),
            )
        }
    }
}

/** 深色时画太阳（点了切浅色），浅色时画月亮 */
@Composable
private fun ThemeGlyph(dark: Boolean) {
    val colors = LocalDsColors.current
    Canvas(Modifier.size(18.dp)) {
        val center = Offset(size.width / 2f, size.height / 2f)
        val radius = size.minDimension * 0.26f
        if (dark) {
            drawCircle(colors.labelSecondary, radius = radius, center = center)
            repeat(8) { i ->
                val angle = Math.PI * i / 4.0
                val dx = cos(angle).toFloat()
                val dy = sin(angle).toFloat()
                drawLine(
                    color = colors.labelSecondary,
                    start = Offset(center.x + dx * radius * 1.5f, center.y + dy * radius * 1.5f),
                    end = Offset(center.x + dx * radius * 2.0f, center.y + dy * radius * 2.0f),
                    strokeWidth = 1.4.dp.toPx(),
                    cap = StrokeCap.Round,
                )
            }
        } else {
            drawCircle(colors.labelSecondary, radius = radius, center = center)
            drawCircle(
                color = colors.bgBase,
                radius = radius * 1.02f,
                center = Offset(center.x + radius * 0.62f, center.y - radius * 0.5f),
            )
        }
    }
}

@Composable
private fun Welcome(greeting: String) {
    val colors = LocalDsColors.current
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Text(
            text = greeting,
            color = colors.labelPrimary,
            fontSize = 20.sp,
            lineHeight = 28.sp,
            fontWeight = FontWeight.Medium,
        )
    }
}

@Composable
private fun MessageRow(index: Int, message: ChatMessage) {
    val colors = LocalDsColors.current
    if (message.role == "user") {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            Box(
                modifier = Modifier
                    .widthIn(max = 300.dp)
                    .background(colors.bubble, RoundedCornerShape(22.dp))
                    .padding(horizontal = 16.dp, vertical = 10.dp),
            ) {
                Text(
                    text = message.content,
                    color = colors.labelPrimary,
                    fontSize = 16.sp,
                    lineHeight = 24.sp,
                )
            }
        }
    } else {
        Column(Modifier.fillMaxWidth()) {
            if (message.reasoning.isNotBlank()) {
                ThinkingBlock(
                    text = message.reasoning,
                    seconds = message.reasoningSeconds,
                    live = message.streaming && message.content.isBlank(),
                    key = index,
                )
            }
            when {
                message.content.isNotBlank() -> Text(
                    text = message.content,
                    color = colors.labelPrimary,
                    fontSize = 16.sp,
                    lineHeight = 28.sp,
                )
                message.streaming -> WaitingDots()
            }
        }
    }
}

@Composable
private fun ThinkingBlock(text: String, seconds: Int?, live: Boolean, key: Int) {
    val colors = LocalDsColors.current
    var expanded by remember(key) { mutableStateOf(false) }

    Column(Modifier.fillMaxWidth().padding(bottom = 10.dp)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(34.dp)
                .clickable { expanded = !expanded },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier
                    .size(6.dp)
                    .background(if (live) colors.brandPrimary else colors.labelTertiary, CircleShape)
            )
            Spacer(Modifier.width(8.dp))
            Text(
                text = when {
                    live -> "正在思考…"
                    seconds != null -> "已深度思考（用时 $seconds 秒）"
                    else -> "已深度思考"
                },
                color = colors.labelSecondary,
                fontSize = 15.sp,
                lineHeight = 22.sp,
            )
            Spacer(Modifier.weight(1f))
            Icon(
                imageVector = Icons.Filled.KeyboardArrowDown,
                contentDescription = if (expanded) "收起思考过程" else "展开思考过程",
                tint = colors.labelTertiary,
                modifier = Modifier
                    .size(18.dp)
                    .rotate(if (expanded) 180f else 0f),
            )
        }

        if (expanded) {
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min)) {
                Box(
                    Modifier
                        .width(1.dp)
                        .fillMaxHeight()
                        .background(colors.labelCaption.copy(alpha = 0.45f))
                )
                Spacer(Modifier.width(12.dp))
                Text(
                    text = text,
                    color = colors.labelSecondary,
                    fontSize = 14.sp,
                    lineHeight = 24.sp,
                    modifier = Modifier.padding(vertical = 6.dp),
                )
            }
        }
    }
}

@Composable
private fun WaitingDots() {
    val colors = LocalDsColors.current
    val transition = rememberInfiniteTransition(label = "waiting")
    Row(Modifier.height(34.dp), verticalAlignment = Alignment.CenterVertically) {
        repeat(3) { index ->
            val alpha by transition.animateFloat(
                initialValue = 0.3f,
                targetValue = 1f,
                animationSpec = infiniteRepeatable(
                    animation = tween(durationMillis = 900, delayMillis = index * 150),
                    repeatMode = RepeatMode.Reverse,
                ),
                label = "dot$index",
            )
            Box(
                Modifier
                    .padding(end = 6.dp)
                    .size(6.dp)
                    .background(colors.labelSecondary.copy(alpha = alpha), CircleShape)
            )
        }
    }
}

@Composable
private fun ChatInputCard(
    value: String,
    onValueChange: (String) -> Unit,
    thinking: Boolean,
    onToggleThinking: () -> Unit,
    model: String,
    modelMenuExpanded: Boolean,
    onModelMenuChange: (Boolean) -> Unit,
    onPickModel: (String) -> Unit,
    onCustomModel: () -> Unit,
    sending: Boolean,
    onSend: () -> Unit,
    onStop: () -> Unit,
) {
    val colors = LocalDsColors.current
    Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp)) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(colors.inputBg)
                .border(1.dp, colors.borderL2, RoundedCornerShape(24.dp)),
        ) {
            BasicTextField(
                value = value,
                onValueChange = onValueChange,
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 42.dp, max = 160.dp)
                    .padding(start = 16.dp, end = 12.dp, top = 12.dp),
                textStyle = TextStyle(fontSize = 16.sp, lineHeight = 24.sp, color = colors.labelPrimary),
                cursorBrush = SolidColor(colors.brandText),
                maxLines = 7,
                decorationBox = { innerTextField ->
                    Box {
                        if (value.isEmpty()) {
                            Text(
                                text = "给瑶光发送消息",
                                color = colors.labelCaption,
                                fontSize = 16.sp,
                                lineHeight = 24.sp,
                            )
                        }
                        innerTextField()
                    }
                },
            )

            Row(
                modifier = Modifier.fillMaxWidth().padding(12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                TogglePill(
                    label = "深度思考",
                    selected = thinking,
                    onClick = onToggleThinking,
                )

                ModelPill(
                    model = model,
                    expanded = modelMenuExpanded,
                    onExpandedChange = onModelMenuChange,
                    onPick = onPickModel,
                    onCustomModel = onCustomModel,
                )

                Spacer(Modifier.weight(1f))

                SendButton(
                    sending = sending,
                    enabled = value.isNotBlank(),
                    onClick = { if (sending) onStop() else onSend() },
                )
            }
        }
    }
}

@Composable
private fun TogglePill(label: String, selected: Boolean, onClick: () -> Unit) {
    val colors = LocalDsColors.current
    Row(
        modifier = Modifier
            .height(34.dp)
            .clip(RoundedCornerShape(18.dp))
            .background(if (selected) colors.ghostActiveFill else Color.Transparent)
            .border(
                width = 1.dp,
                color = if (selected) colors.ghostActiveBorder else colors.borderL2,
                shape = RoundedCornerShape(18.dp),
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(
            text = label,
            color = if (selected) colors.brandText else colors.labelPrimary,
            fontSize = 13.sp,
            fontWeight = FontWeight.Medium,
        )
    }
}

@Composable
private fun ModelPill(
    model: String,
    expanded: Boolean,
    onExpandedChange: (Boolean) -> Unit,
    onPick: (String) -> Unit,
    onCustomModel: () -> Unit,
) {
    val colors = LocalDsColors.current
    Box {
        Row(
            modifier = Modifier
                .height(34.dp)
                .clip(RoundedCornerShape(18.dp))
                .border(1.dp, colors.borderL2, RoundedCornerShape(18.dp))
                .clickable { onExpandedChange(true) }
                .padding(start = 12.dp, end = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            Text(
                text = shortModelName(model),
                color = colors.labelPrimary,
                fontSize = 13.sp,
                fontWeight = FontWeight.Medium,
            )
            Icon(
                imageVector = Icons.Filled.KeyboardArrowDown,
                contentDescription = "选择模型",
                tint = colors.labelSecondary,
                modifier = Modifier.size(16.dp),
            )
        }
        DropdownMenu(
            expanded = expanded,
            onDismissRequest = { onExpandedChange(false) },
        ) {
            DropdownMenuItem(
                text = { Text("deepseek-flash", fontSize = 14.sp) },
                onClick = { onPick("deepseek-flash") },
            )
            DropdownMenuItem(
                text = { Text("deepseek-v4-pro", fontSize = 14.sp) },
                onClick = { onPick("deepseek-v4-pro") },
            )
            HorizontalDivider()
            DropdownMenuItem(
                text = { Text("自定义模型…", fontSize = 14.sp) },
                onClick = onCustomModel,
            )
        }
    }
}

private fun shortModelName(model: String): String = when (model) {
    "deepseek-flash" -> "Flash"
    "deepseek-v4-pro" -> "V4 Pro"
    else -> model
}

@Composable
private fun SendButton(sending: Boolean, enabled: Boolean, onClick: () -> Unit) {
    val colors = LocalDsColors.current
    val active = enabled || sending
    Box(
        modifier = Modifier
            .size(34.dp)
            .clip(CircleShape)
            .background(colors.brandPrimary.copy(alpha = if (active) 1f else 0.4f))
            .clickable(enabled = active, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        if (sending) {
            Box(Modifier.size(10.dp).background(Color.White, RoundedCornerShape(2.dp)))
        } else {
            Canvas(Modifier.size(16.dp)) {
                val stroke = 2.dp.toPx()
                drawLine(
                    color = Color.White,
                    start = Offset(size.width / 2f, size.height),
                    end = Offset(size.width / 2f, stroke),
                    strokeWidth = stroke,
                    cap = StrokeCap.Round,
                )
                drawLine(
                    color = Color.White,
                    start = Offset(size.width / 2f, stroke),
                    end = Offset(stroke * 1.6f, size.height * 0.42f),
                    strokeWidth = stroke,
                    cap = StrokeCap.Round,
                )
                drawLine(
                    color = Color.White,
                    start = Offset(size.width / 2f, stroke),
                    end = Offset(size.width - stroke * 1.6f, size.height * 0.42f),
                    strokeWidth = stroke,
                    cap = StrokeCap.Round,
                )
            }
        }
    }
}

@Composable
private fun SettingsDialog(
    current: Settings,
    onDismiss: () -> Unit,
    onSave: (Settings) -> Unit,
) {
    val colors = LocalDsColors.current
    var apiKey by remember { mutableStateOf(current.apiKey) }
    var baseUrl by remember { mutableStateOf(current.baseUrl) }
    var model by remember { mutableStateOf(current.model) }
    var systemPrompt by remember { mutableStateOf(current.systemPrompt) }
    var thinking by remember { mutableStateOf(current.thinkingEnabled) }
    var effort by remember { mutableStateOf(current.reasoningEffort) }
    var themeMode by remember { mutableStateOf(current.themeMode) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = colors.bgBase,
        titleContentColor = colors.labelPrimary,
        textContentColor = colors.labelSecondary,
        title = {
            Text("设置", color = colors.labelPrimary, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                LabeledField("外观") {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ThemeMode.entries.forEach { mode ->
                            SelectChip(
                                label = mode.label,
                                selected = themeMode == mode,
                                onClick = { themeMode = mode },
                            )
                        }
                    }
                }

                LabeledField("API Key") {
                    OutlinedInput(
                        value = apiKey,
                        onValueChange = { apiKey = it },
                        placeholder = "sk-…",
                        password = true,
                    )
                }

                LabeledField("Base URL") {
                    OutlinedInput(
                        value = baseUrl,
                        onValueChange = { baseUrl = it },
                        placeholder = "https://api.deepseek.com",
                    )
                }

                LabeledField("模型") {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            SelectChip(
                                label = "deepseek-flash",
                                selected = model == "deepseek-flash",
                                onClick = { model = "deepseek-flash" },
                            )
                            SelectChip(
                                label = "deepseek-v4-pro",
                                selected = model == "deepseek-v4-pro",
                                onClick = { model = "deepseek-v4-pro" },
                            )
                        }
                        OutlinedInput(
                            value = model,
                            onValueChange = { model = it },
                            placeholder = "自定义模型名",
                        )
                    }
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("深度思考", color = colors.labelPrimary, fontSize = 14.sp)
                        Text("关闭后直接输出答案", color = colors.labelTertiary, fontSize = 11.sp)
                    }
                    Switch(checked = thinking, onCheckedChange = { thinking = it })
                }

                if (thinking) {
                    LabeledField("思考强度") {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            SelectChip("低", effort == Effort.LOW) { effort = Effort.LOW }
                            SelectChip("高", effort == Effort.HIGH) { effort = Effort.HIGH }
                            SelectChip("最高", effort == Effort.MAX) { effort = Effort.MAX }
                        }
                    }
                }

                LabeledField("系统提示词") {
                    OutlinedInput(
                        value = systemPrompt,
                        onValueChange = { systemPrompt = it },
                        placeholder = "可选，例如：你是一个简洁的助手",
                        minLines = 2,
                    )
                }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                onSave(
                    Settings(
                        apiKey = apiKey.trim(),
                        baseUrl = baseUrl.trim().ifBlank { "https://api.deepseek.com" },
                        model = model.trim().ifBlank { "deepseek-flash" },
                        systemPrompt = systemPrompt,
                        thinkingEnabled = thinking,
                        reasoningEffort = effort,
                        themeMode = themeMode,
                    )
                )
            }) {
                Text("保存", color = colors.brandText)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("取消", color = colors.labelSecondary)
            }
        },
    )
}

@Composable
private fun LabeledField(label: String, content: @Composable () -> Unit) {
    val colors = LocalDsColors.current
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, color = colors.labelSecondary, fontSize = 12.sp)
        content()
    }
}

@Composable
private fun OutlinedInput(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    password: Boolean = false,
    minLines: Int = 1,
) {
    val colors = LocalDsColors.current
    androidx.compose.material3.OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = Modifier.fillMaxWidth(),
        singleLine = minLines == 1,
        minLines = minLines,
        maxLines = if (minLines == 1) 1 else 5,
        textStyle = TextStyle(fontSize = 13.sp, color = colors.labelPrimary),
        placeholder = { Text(placeholder, fontSize = 13.sp, color = colors.labelCaption) },
        visualTransformation = if (password) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
        keyboardOptions = KeyboardOptions(keyboardType = if (password) KeyboardType.Password else KeyboardType.Text),
        shape = RoundedCornerShape(10.dp),
        colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
            focusedBorderColor = colors.brandPrimary,
            unfocusedBorderColor = colors.borderL3,
            focusedContainerColor = Color.Transparent,
            unfocusedContainerColor = Color.Transparent,
            cursorColor = colors.brandText,
        ),
    )
}

@Composable
private fun SelectChip(label: String, selected: Boolean, onClick: () -> Unit) {
    val colors = LocalDsColors.current
    Box(
        modifier = Modifier
            .height(32.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(if (selected) colors.ghostActiveFill else Color.Transparent)
            .border(
                width = 1.dp,
                color = if (selected) colors.ghostActiveBorder else colors.borderL2,
                shape = RoundedCornerShape(16.dp),
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            color = if (selected) colors.brandText else colors.labelSecondary,
            fontSize = 12.sp,
            fontWeight = if (selected) FontWeight.Medium else FontWeight.Normal,
        )
    }
}
