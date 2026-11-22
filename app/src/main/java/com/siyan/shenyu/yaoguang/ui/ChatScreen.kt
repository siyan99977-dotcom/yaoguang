package com.siyan.shenyu.yaoguang.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.siyan.shenyu.yaoguang.data.Effort
import com.siyan.shenyu.yaoguang.data.Settings
import com.siyan.shenyu.yaoguang.ui.theme.InkDeep
import com.siyan.shenyu.yaoguang.ui.theme.InkMid
import com.siyan.shenyu.yaoguang.ui.theme.YaoguangCyan
import com.siyan.shenyu.yaoguang.ui.theme.YaoguangGold

@Composable
fun ChatScreen(vm: ChatViewModel = viewModel()) {
    var input by rememberSaveable { mutableStateOf("") }
    var showSettings by rememberSaveable { mutableStateOf(false) }
    val listState = rememberLazyListState()
    val last = vm.messages.lastOrNull()

    LaunchedEffect(vm.messages.size, last?.content?.length, last?.reasoning?.length) {
        if (vm.messages.isNotEmpty()) listState.scrollToItem(vm.messages.lastIndex)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(listOf(InkDeep, InkMid, Color(0xFF03050A))))
            .windowInsetsPadding(WindowInsets.safeDrawing)
            .imePadding()
    ) {
        Header(
            onSettings = { showSettings = true },
            onClear = vm::clearChat,
        )

        Box(Modifier.weight(1f)) {
            if (vm.messages.isEmpty()) {
                EmptyState()
            } else {
                LazyColumn(
                    state = listState,
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    itemsIndexed(vm.messages) { index, message ->
                        MessageItem(index, message)
                    }
                }
            }
        }

        vm.error?.let { message ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 4.dp)
                    .background(Color(0xFF3A1418), RoundedCornerShape(12.dp))
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = message,
                    color = Color(0xFFFFB4B4),
                    fontSize = 12.sp,
                    lineHeight = 17.sp,
                    modifier = Modifier.weight(1f),
                )
                Text(
                    text = "关闭",
                    color = Color(0xFFFFB4B4),
                    fontSize = 12.sp,
                    modifier = Modifier
                        .clickable { vm.dismissError() }
                        .padding(start = 12.dp),
                )
            }
        }

        InputBar(
            value = input,
            onValueChange = { input = it },
            sending = vm.sending,
            onSend = {
                vm.send(input)
                input = ""
            },
            onStop = vm::stop,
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
private fun Header(onSettings: () -> Unit, onClear: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(start = 20.dp, end = 12.dp, top = 10.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(7.dp).background(YaoguangCyan, CircleShape))
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(
                text = "瑶光",
                color = Color(0xFFF2F8FF),
                fontSize = 19.sp,
                fontWeight = FontWeight.Medium,
                letterSpacing = 3.sp,
            )
            Text(
                text = "DeepSeek · 免登录 · 开源",
                color = YaoguangGold.copy(alpha = 0.6f),
                fontSize = 10.sp,
                letterSpacing = 1.sp,
            )
        }
        TextButton(onClick = onClear) {
            Text("清空", color = Color(0xFF8FA2B8), fontSize = 12.sp)
        }
        TextButton(onClick = onSettings) {
            Text("设置", color = YaoguangCyan, fontSize = 12.sp)
        }
    }
}

@Composable
private fun EmptyState() {
    Column(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            text = "神 羽",
            color = YaoguangCyan.copy(alpha = 0.7f),
            fontSize = 11.sp,
            letterSpacing = 8.sp,
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = "瑶光",
            color = Color(0xFFF2F8FF),
            fontSize = 40.sp,
            fontWeight = FontWeight.Light,
            letterSpacing = 6.sp,
        )
        Spacer(Modifier.height(14.dp))
        Text(
            text = "在「设置」里填入 API Key 就能开始对话",
            color = Color(0xFF7D8CA3),
            fontSize = 12.sp,
        )
    }
}

@Composable
private fun MessageItem(index: Int, message: ChatMessage) {
    val isUser = message.role == "user"
    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = if (isUser) Alignment.End else Alignment.Start,
    ) {
        if (!isUser && message.reasoning.isNotBlank()) {
            ReasoningBlock(
                text = message.reasoning,
                live = message.streaming && message.content.isBlank(),
                key = index,
            )
            Spacer(Modifier.height(8.dp))
        }

        when {
            isUser -> Bubble(text = message.content, isUser = true)
            message.content.isNotBlank() -> Bubble(text = message.content, isUser = false)
            message.streaming -> Text(
                text = "…",
                color = YaoguangCyan.copy(alpha = 0.7f),
                fontSize = 14.sp,
                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
            )
        }
    }
}

@Composable
private fun Bubble(text: String, isUser: Boolean) {
    Box(
        modifier = Modifier
            .widthIn(max = 330.dp)
            .background(
                color = if (isUser) YaoguangCyan.copy(alpha = 0.12f) else Color.White.copy(alpha = 0.05f),
                shape = RoundedCornerShape(
                    topStart = 16.dp,
                    topEnd = 16.dp,
                    bottomStart = if (isUser) 16.dp else 4.dp,
                    bottomEnd = if (isUser) 4.dp else 16.dp,
                ),
            )
            .border(
                width = 1.dp,
                color = if (isUser) YaoguangCyan.copy(alpha = 0.20f) else Color.White.copy(alpha = 0.08f),
                shape = RoundedCornerShape(16.dp),
            )
            .padding(horizontal = 14.dp, vertical = 11.dp),
    ) {
        Text(
            text = text,
            color = Color(0xFFE6EEF9),
            fontSize = 14.sp,
            lineHeight = 22.sp,
        )
    }
}

@Composable
private fun ReasoningBlock(text: String, live: Boolean, key: Int) {
    var expanded by remember(key) { mutableStateOf(false) }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(Color.White.copy(alpha = 0.03f), RoundedCornerShape(14.dp))
            .border(1.dp, Color.White.copy(alpha = 0.06f), RoundedCornerShape(14.dp))
            .clickable { expanded = !expanded }
            .padding(horizontal = 12.dp, vertical = 10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                text = if (live) "思考中" else "思考过程",
                color = YaoguangGold.copy(alpha = 0.85f),
                fontSize = 10.sp,
                letterSpacing = 2.sp,
            )
            Spacer(Modifier.weight(1f))
            Text(
                text = if (expanded) "收起" else "展开",
                color = Color(0xFF6E7F96),
                fontSize = 10.sp,
            )
        }
        Spacer(Modifier.height(6.dp))
        Text(
            text = text,
            color = Color(0xFF8FA2B8),
            fontSize = 12.sp,
            lineHeight = 19.sp,
            maxLines = if (expanded) Int.MAX_VALUE else 3,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun InputBar(
    value: String,
    onValueChange: (String) -> Unit,
    sending: Boolean,
    onSend: () -> Unit,
    onStop: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.Bottom,
    ) {
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            modifier = Modifier.weight(1f),
            placeholder = { Text("说点什么…", color = Color(0xFF5E6B7E), fontSize = 13.sp) },
            maxLines = 5,
            shape = RoundedCornerShape(18.dp),
            textStyle = androidx.compose.ui.text.TextStyle(fontSize = 14.sp, color = Color(0xFFE6EEF9)),
        )
        Spacer(Modifier.width(8.dp))
        if (sending) {
            Button(
                onClick = onStop,
                shape = RoundedCornerShape(18.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = Color(0xFF35202A),
                    contentColor = Color(0xFFFFA9C0),
                ),
                contentPadding = PaddingValues(horizontal = 18.dp, vertical = 14.dp),
            ) {
                Text("停止", fontSize = 13.sp)
            }
        } else {
            Button(
                onClick = onSend,
                enabled = value.isNotBlank(),
                shape = RoundedCornerShape(18.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = YaoguangCyan,
                    contentColor = Color(0xFF001318),
                ),
                contentPadding = PaddingValues(horizontal = 18.dp, vertical = 14.dp),
            ) {
                Text("发送", fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SettingsDialog(
    current: Settings,
    onDismiss: () -> Unit,
    onSave: (Settings) -> Unit,
) {
    var apiKey by remember { mutableStateOf(current.apiKey) }
    var baseUrl by remember { mutableStateOf(current.baseUrl) }
    var model by remember { mutableStateOf(current.model) }
    var systemPrompt by remember { mutableStateOf(current.systemPrompt) }
    var thinking by remember { mutableStateOf(current.thinkingEnabled) }
    var effort by remember { mutableStateOf(current.reasoningEffort) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text("设置", color = Color(0xFFF2F8FF), fontSize = 16.sp, letterSpacing = 2.sp)
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                LabeledField("API Key") {
                    OutlinedTextField(
                        value = apiKey,
                        onValueChange = { apiKey = it },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        placeholder = { Text("sk-…", fontSize = 13.sp) },
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        textStyle = androidx.compose.ui.text.TextStyle(fontSize = 13.sp),
                    )
                }

                LabeledField("Base URL") {
                    OutlinedTextField(
                        value = baseUrl,
                        onValueChange = { baseUrl = it },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        textStyle = androidx.compose.ui.text.TextStyle(fontSize = 13.sp),
                    )
                }

                LabeledField("模型") {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            ModelChip("deepseek-flash", model == "deepseek-flash") {
                                model = "deepseek-flash"
                            }
                            ModelChip("deepseek-v4-pro", model == "deepseek-v4-pro") {
                                model = "deepseek-v4-pro"
                            }
                        }
                        OutlinedTextField(
                            value = model,
                            onValueChange = { model = it },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            placeholder = { Text("自定义模型名", fontSize = 13.sp) },
                            textStyle = androidx.compose.ui.text.TextStyle(fontSize = 13.sp),
                        )
                    }
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("思考模式", color = Color(0xFFD5E2F2), fontSize = 13.sp)
                        Text("关闭后直接输出答案", color = Color(0xFF6E7F96), fontSize = 10.sp)
                    }
                    Switch(checked = thinking, onCheckedChange = { thinking = it })
                }

                if (thinking) {
                    LabeledField("思考强度") {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            EffortChip("低", effort == Effort.LOW) { effort = Effort.LOW }
                            EffortChip("高", effort == Effort.HIGH) { effort = Effort.HIGH }
                            EffortChip("最高", effort == Effort.MAX) { effort = Effort.MAX }
                        }
                    }
                }

                LabeledField("系统提示词") {
                    OutlinedTextField(
                        value = systemPrompt,
                        onValueChange = { systemPrompt = it },
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 2,
                        maxLines = 5,
                        placeholder = { Text("可选，例如：你是一个简洁的助手", fontSize = 13.sp) },
                        textStyle = androidx.compose.ui.text.TextStyle(fontSize = 13.sp),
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
                    )
                )
            }) {
                Text("保存", color = YaoguangCyan)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("取消", color = Color(0xFF8FA2B8))
            }
        },
    )
}

@Composable
private fun LabeledField(label: String, content: @Composable () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, color = Color(0xFF9FB0C6), fontSize = 11.sp, letterSpacing = 1.sp)
        content()
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ModelChip(label: String, selected: Boolean, onClick: () -> Unit) {
    FilterChip(
        selected = selected,
        onClick = onClick,
        label = { Text(label, fontSize = 11.sp) },
        colors = FilterChipDefaults.filterChipColors(
            selectedContainerColor = YaoguangCyan.copy(alpha = 0.18f),
            selectedLabelColor = YaoguangCyan,
            labelColor = Color(0xFF8FA2B8),
        ),
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun EffortChip(label: String, selected: Boolean, onClick: () -> Unit) {
    FilterChip(
        selected = selected,
        onClick = onClick,
        label = { Text(label, fontSize = 11.sp) },
        colors = FilterChipDefaults.filterChipColors(
            selectedContainerColor = YaoguangGold.copy(alpha = 0.18f),
            selectedLabelColor = YaoguangGold,
            labelColor = Color(0xFF8FA2B8),
        ),
    )
}
