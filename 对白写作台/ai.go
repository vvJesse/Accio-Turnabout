package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"time"
)

const sceneModel = "deepseek-flash"

const sceneInstructions = `你是文字游戏的场景初稿助手。把作者随手描述的这一个场景写成可以逐段编辑的中文脚本。
保留作者给出的事件顺序、角色关系、各人此刻知道的事、明确要求保留的句子。不要自行揭开谜底、改动世界规则或补出下一场。可以把概要中隐含的动作和言外之意写成自然的短对白。旁白写可见、可闻的事，少解释人物想法。直接进入情境，停在笔记指定的收尾处。
text 块的 value 每行写一句，格式为「人物名：台词」或「旁白：动作」。连续对白放在同一块里，尽量用提供的名字。
只有笔记提出要让玩家选择、或明确描述了玩家要做的判断时才加 choice。三个具体选项，只有一个能推进，correct 使用 A=0、B=1、C=2。success 是选对后才显示的对白或旁白，error 是选错后重选的一句提示。选择前先交代足够的信息，错误选项要像真的可能会选。没有选择就写连续对白。
只有作者明确提到动画、过场或镜头时才加 animation。note 用文字写这段要看到什么、听到什么。每个块只写该类型规定的字段。返回 JSON 对象 {"blocks":[...]}。三种块的例子是 {"kind":"text","value":"旁白：门开了。"}、{"kind":"animation","note":"镜头转向门口。"}、{"kind":"choice","options":["选项一","选项二","选项三"],"correct":1,"success":"某人：请进。","error":"再看看门上的标记。"}。`

type sceneNotes struct {
	Title    string   `json:"title"`
	Location string   `json:"location"`
	Speakers []string `json:"speakers"`
	Notes    string   `json:"notes"`
}

type sceneCandidate struct {
	Blocks []json.RawMessage `json:"blocks"`
}

var errIncomplete = errors.New("model returned no complete scene")

func (candidate sceneCandidate) valid() bool {
	if len(candidate.Blocks) == 0 || len(candidate.Blocks) > 60 {
		return false
	}
	for _, raw := range candidate.Blocks {
		var block struct {
			Kind    string    `json:"kind"`
			Value   string    `json:"value"`
			Note    string    `json:"note"`
			Options []*string `json:"options"`
			Success string    `json:"success"`
			Error   string    `json:"error"`
		}
		if json.Unmarshal(raw, &block) != nil {
			return false
		}
		switch block.Kind {
		case "text":
			if strings.TrimSpace(block.Value) == "" {
				return false
			}
		case "animation":
			if strings.TrimSpace(block.Note) == "" {
				return false
			}
		case "choice":
			if len(block.Options) != 3 || strings.TrimSpace(block.Success) == "" || strings.TrimSpace(block.Error) == "" {
				return false
			}
			seen := map[string]bool{}
			for _, option := range block.Options {
				if option == nil || strings.TrimSpace(*option) == "" || seen[strings.TrimSpace(*option)] {
					return false
				}
				seen[strings.TrimSpace(*option)] = true
			}
		}
	}
	raw, err := json.Marshal(map[string]any{"version": 1, "scenes": []any{map[string]any{
		"id": "candidate", "title": "", "location": "", "blocks": candidate.Blocks,
	}}})
	return err == nil && len(raw) <= 128<<10 && validDraft(raw)
}

func generateScene(ctx context.Context, client *http.Client, endpoint, key string, notes sceneNotes) (sceneCandidate, error) {
	input, err := json.Marshal(notes)
	if err != nil {
		return sceneCandidate{}, err
	}
	payload, err := json.Marshal(map[string]any{
		"model": sceneModel, "max_tokens": 4800,
		"thinking":        map[string]string{"type": "disabled"},
		"response_format": map[string]string{"type": "json_object"},
		"messages":        []map[string]string{{"role": "system", "content": sceneInstructions}, {"role": "user", "content": string(input)}},
	})
	if err != nil {
		return sceneCandidate{}, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		return sceneCandidate{}, err
	}
	req.Header.Set("Authorization", "Bearer "+key)
	req.Header.Set("Content-Type", "application/json")
	resp, err := client.Do(req)
	if err != nil {
		return sceneCandidate{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return sceneCandidate{}, &modelStatusError{status: resp.StatusCode, requestID: resp.Header.Get("x-request-id")}
	}
	var body struct {
		Choices []struct {
			FinishReason string `json:"finish_reason"`
			Message      struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 512<<10)).Decode(&body); err != nil || len(body.Choices) != 1 {
		return sceneCandidate{}, errIncomplete
	}
	choice := body.Choices[0]
	var candidate sceneCandidate
	if choice.FinishReason != "stop" || json.Unmarshal([]byte(choice.Message.Content), &candidate) != nil || !candidate.valid() {
		return sceneCandidate{}, errIncomplete
	}
	return candidate, nil
}

type modelStatusError struct {
	status    int
	requestID string
}

func (e *modelStatusError) Error() string { return http.StatusText(e.status) }

func (a *site) ai(w http.ResponseWriter, r *http.Request) {
	key := strings.TrimSpace(os.Getenv("DEEPSEEK_API_KEY"))
	if r.URL.Path == "/api/ai/config" && r.Method == http.MethodGet {
		jsonResponse(w, http.StatusOK, map[string]bool{"configured": key != ""})
		return
	}
	if r.URL.Path != "/api/ai/scene" || r.Method != http.MethodPost {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	if key == "" {
		fail(w, http.StatusServiceUnavailable, "ai_not_configured")
		return
	}
	var notes sceneNotes
	if !decode(w, r, 64<<10, &notes) {
		return
	}
	notes.Notes = strings.TrimSpace(notes.Notes)
	if notes.Notes == "" || len(notes.Notes) > 24000 || len(notes.Title) > 512 || len(notes.Location) > 512 || len(notes.Speakers) > 100 {
		fail(w, http.StatusBadRequest, "invalid_notes")
		return
	}
	select {
	case a.generation <- struct{}{}:
		defer func() { <-a.generation }()
	default:
		fail(w, http.StatusTooManyRequests, "generating")
		return
	}
	_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(80 * time.Second))
	ctx, cancel := context.WithTimeout(r.Context(), 72*time.Second)
	defer cancel()
	candidate, err := generateScene(ctx, http.DefaultClient, "https://api.deepseek.com/chat/completions", key, notes)
	if err == nil {
		jsonResponse(w, http.StatusOK, candidate)
		return
	}
	var statusError *modelStatusError
	if errors.As(err, &statusError) {
		log.Printf("model returned status %d, request %q", statusError.status, statusError.requestID)
		switch statusError.status {
		case 401:
			fail(w, http.StatusBadGateway, "provider_key")
		case 403, 404:
			fail(w, http.StatusBadGateway, "provider_access")
		case 402, 429:
			fail(w, http.StatusBadGateway, "provider_limit")
		default:
			fail(w, http.StatusBadGateway, "provider_unavailable")
		}
	} else if errors.Is(err, errIncomplete) {
		fail(w, http.StatusBadGateway, "incomplete_scene")
	} else {
		fail(w, http.StatusBadGateway, "provider_unavailable")
	}
}
