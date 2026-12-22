package core

import (
	"regexp"
	"slices"
	"testing"
)

func TestLangFromLocale(t *testing.T) {
	tests := []struct {
		name   string
		locale string
		want   Lang
	}{
		{name: "simplified Chinese", locale: "zh_CN.UTF-8", want: LangZhCN},
		{name: "Chinese language tag", locale: "zh-Hans", want: LangZhCN},
		{name: "Windows Chinese locale", locale: "Chinese (Simplified)_China.936", want: LangZhCN},
		{name: "English locale", locale: "en_US.UTF-8", want: LangEnUS},
		{name: "C locale", locale: "C.UTF-8", want: LangEnUS},
		{name: "Spanish outside Spain", locale: "es_MX.UTF-8", want: LangEsES},
		{name: "Portuguese language tag", locale: "pt-BR", want: LangPtBR},
		{name: "Windows Russian locale", locale: "Russian_Russia.1251", want: LangRuRU},
		{name: "Japanese locale", locale: "ja_JP.UTF-8", want: LangJaJP},
		{name: "German locale with modifier", locale: "de_DE@euro", want: LangDeDE},
		{name: "bare French language", locale: "fr", want: LangFrFR},
		{name: "unsupported locale", locale: "pl_PL.UTF-8", want: LangEnUS},
		{name: "locale preference list", locale: "zh_CN:en_US", want: LangZhCN},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if got := langFromLocale(test.locale); got != test.want {
				t.Fatalf("langFromLocale(%q) = %q, want %q", test.locale, got, test.want)
			}
		})
	}
}

func TestLangFromEnvironmentUsesLocalePrecedence(t *testing.T) {
	env := map[string]string{
		"LC_ALL":      "",
		"LC_MESSAGES": "",
		"LANG":        "zh_CN.UTF-8",
		"LANGUAGE":    "",
	}
	getenv := func(key string) string { return env[key] }

	if got := langFromEnvironment(getenv); got != LangZhCN {
		t.Fatalf("langFromEnvironment() = %q, want %q", got, LangZhCN)
	}

	env["LC_MESSAGES"] = "en_US.UTF-8"
	if got := langFromEnvironment(getenv); got != LangEnUS {
		t.Fatalf("LC_MESSAGES should override LANG, got %q", got)
	}

	env["LC_ALL"] = "zh_TW.UTF-8"
	if got := langFromEnvironment(getenv); got != LangZhCN {
		t.Fatalf("LC_ALL should override LC_MESSAGES, got %q", got)
	}
}

func TestLangFromEnvironmentDefaultsToEnglish(t *testing.T) {
	if got := langFromEnvironment(func(string) string { return "" }); got != LangEnUS {
		t.Fatalf("empty locale environment = %q, want %q", got, LangEnUS)
	}
}

func TestSystemLangPrefersUILanguages(t *testing.T) {
	getenv := func(key string) string {
		if key == "LANG" {
			return "en_US.UTF-8"
		}
		return ""
	}
	tests := []struct {
		name        string
		uiLanguages []string
		want        Lang
	}{
		{name: "Chinese Windows", uiLanguages: []string{"zh-CN", "en-US"}, want: LangZhCN},
		{name: "Japanese Windows", uiLanguages: []string{"ja-JP"}, want: LangJaJP},
		{name: "unsupported display language", uiLanguages: []string{"pl-PL", "zh-CN"}, want: LangEnUS},
		{name: "environment fallback", want: LangEnUS},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if got := systemLang(test.uiLanguages, getenv); got != test.want {
				t.Fatalf("systemLang(%v) = %q, want %q", test.uiLanguages, got, test.want)
			}
		})
	}
}

var formatVerb = regexp.MustCompile(`%[a-z]`)

func TestTranslationsMatchEnglish(t *testing.T) {
	english := translations[LangEnUS]
	for lang, messages := range translations {
		for key, source := range english {
			message, ok := messages[key]
			if !ok || message == "" {
				t.Errorf("%s is missing %q", lang, key)
				continue
			}
			if got, want := formatVerb.FindAllString(message, -1), formatVerb.FindAllString(source, -1); !slices.Equal(got, want) {
				t.Errorf("%s %q has format verbs %v, want %v", lang, key, got, want)
			}
		}
		for key := range messages {
			if _, ok := english[key]; !ok {
				t.Errorf("%s has unknown key %q", lang, key)
			}
		}
	}
}

func TestSetLangAcceptsOnlySupportedLanguages(t *testing.T) {
	i := NewI18n()
	for lang := range translations {
		i.SetLang(lang)
		if got := i.GetLang(); got != lang {
			t.Errorf("SetLang(%q) left language %q", lang, got)
		}
	}
	i.SetLang(LangJaJP)
	i.SetLang("pl-PL")
	if got := i.GetLang(); got != LangJaJP {
		t.Errorf("unsupported language changed the active language to %q", got)
	}
}
