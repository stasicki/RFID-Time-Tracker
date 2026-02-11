package main

import (
	"errors"
	"os"
	"path/filepath"
	"runtime"
)

const (
	appDirName     = "RFID-Time-Tracker"
	dbFileName     = "rfid-time-tracker.db"
	configFileName = "init.json"
	logsDirName    = "logs"
)

// getAppDataDir returns the per-user data directory for the app and creates it if needed.
func getAppDataDir() (string, error) {
	baseDir, err := resolveBaseDataDir()
	if err != nil {
		return "", err
	}

	appDir := filepath.Join(baseDir, appDirName)
	if err := os.MkdirAll(appDir, 0o755); err != nil {
		return "", err
	}
	return appDir, nil
}

// getDBPath returns the full path to the SQLite database file in the user data directory.
func getDBPath() (string, error) {
	dataDir, err := getAppDataDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(dataDir, dbFileName), nil
}

// getConfigPath returns the full path to the init/config file in the user data directory.
func getConfigPath() (string, error) {
	dataDir, err := getAppDataDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(dataDir, configFileName), nil
}

// getLogsDir returns the logs directory, ensuring it exists.
func getLogsDir() (string, error) {
	dataDir, err := getAppDataDir()
	if err != nil {
		return "", err
	}
	return ensureLogsDir(dataDir)
}

// ensureLogsDir makes sure the logs subdirectory exists within the provided dataDir.
func ensureLogsDir(dataDir string) (string, error) {
	logsDir := filepath.Join(dataDir, logsDirName)
	if err := os.MkdirAll(logsDir, 0o755); err != nil {
		return "", err
	}
	return logsDir, nil
}

func resolveBaseDataDir() (string, error) {
	switch runtime.GOOS {
	case "windows":
		if dir := os.Getenv("LOCALAPPDATA"); dir != "" {
			return dir, nil
		}
		if dir, err := os.UserCacheDir(); err == nil && dir != "" {
			return dir, nil
		}
		if dir, err := os.UserConfigDir(); err == nil && dir != "" {
			return dir, nil
		}
	case "darwin":
		if dir, err := os.UserConfigDir(); err == nil && dir != "" {
			return dir, nil
		}
		if home, err := os.UserHomeDir(); err == nil && home != "" {
			return filepath.Join(home, "Library", "Application Support"), nil
		}
	default:
		if dir := os.Getenv("XDG_DATA_HOME"); dir != "" {
			return dir, nil
		}
		if home, err := os.UserHomeDir(); err == nil && home != "" {
			return filepath.Join(home, ".local", "share"), nil
		}
		if dir, err := os.UserConfigDir(); err == nil && dir != "" {
			return dir, nil
		}
	}

	if dir, err := os.UserConfigDir(); err == nil && dir != "" {
		return dir, nil
	}
	if dir, err := os.UserHomeDir(); err == nil && dir != "" {
		return dir, nil
	}
	return "", errors.New("unable to determine user data directory")
}

func legacyDataDir() (string, error) {
	exePath, err := os.Executable()
	if err != nil {
		return "", err
	}
	return filepath.Dir(exePath), nil
}
