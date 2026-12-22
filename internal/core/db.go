package core

import (
	"os"
	"path/filepath"
	"time"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

type DownloadRecord struct {
	ID         string `gorm:"primaryKey"`
	URL        string `gorm:"not null"`
	Title      string
	Thumbnail  string
	Quality    string
	Status     string  `gorm:"not null;default:'pending'"`
	Progress   float64 `gorm:"default:0"`
	Speed      string
	ETA        string
	Size       string
	OutputPath string
	OutputDir  string `gorm:"not null"`
	Error      string
	CreatedAt  string `gorm:"not null"`

	MediaOptions *downloadMediaOptions `gorm:"serializer:json" json:"-"`
}

// SettingValueRecord stores one Registry-managed setting as JSON.
type SettingValueRecord struct {
	Key       string    `gorm:"primaryKey"`
	Value     string    `gorm:"not null"`
	UpdatedAt time.Time `gorm:"autoUpdateTime"`
}

type SettingsMetadata struct {
	ID            uint `gorm:"primaryKey"`
	SchemaVersion int  `gorm:"not null"`
}

func openDB() (*gorm.DB, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return nil, err
	}
	appDir := filepath.Join(dir, "YT-GO")
	if err := os.MkdirAll(appDir, 0700); err != nil {
		return nil, err
	}
	dbPath := filepath.Join(appDir, "history.db")
	db, err := gorm.Open(sqlite.Open(dbPath), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		return nil, err
	}
	if err := db.AutoMigrate(&DownloadRecord{}, &SettingValueRecord{}, &SettingsMetadata{}, &LogRecord{}); err != nil {
		return nil, err
	}
	metadata := SettingsMetadata{ID: 1, SchemaVersion: SettingsSchemaVersion}
	if err := db.Where("id = ?", metadata.ID).FirstOrCreate(&metadata).Error; err != nil {
		return nil, err
	}
	if err := migrateYouTubeDownloads(db); err != nil {
		return nil, err
	}
	return db, nil
}

func recoverInterruptedDownloads(db *gorm.DB, message string) error {
	return db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("status = ?", "cancelled").Delete(&DownloadRecord{}).Error; err != nil {
			return err
		}
		return tx.Model(&DownloadRecord{}).
			Where("status IN ?", []string{"pending", "downloading"}).
			Updates(map[string]any{"status": "error", "error": message, "speed": "", "eta": ""}).Error
	})
}

func taskToRecord(t *DownloadTask) DownloadRecord {
	return DownloadRecord{
		ID:         t.ID,
		URL:        t.URL,
		Title:      t.Title,
		Thumbnail:  t.Thumbnail,
		Quality:    t.Quality,
		Status:     t.Status,
		Progress:   t.Progress,
		Speed:      t.Speed,
		ETA:        t.ETA,
		Size:       t.Size,
		OutputPath: t.OutputPath,
		OutputDir:  t.OutputDir,
		Error:      t.Error,
		CreatedAt:  t.CreatedAt,

		MediaOptions: t.mediaOptions,
	}
}

func recordToTask(r DownloadRecord) *DownloadTask {
	return &DownloadTask{
		ID:         r.ID,
		URL:        r.URL,
		Title:      r.Title,
		Thumbnail:  r.Thumbnail,
		Quality:    r.Quality,
		Status:     r.Status,
		Progress:   r.Progress,
		Speed:      r.Speed,
		ETA:        r.ETA,
		Size:       r.Size,
		OutputPath: r.OutputPath,
		OutputDir:  r.OutputDir,
		Error:      r.Error,
		CreatedAt:  r.CreatedAt,

		mediaOptions: r.MediaOptions,
	}
}
