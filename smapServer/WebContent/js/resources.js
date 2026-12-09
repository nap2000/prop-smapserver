/*
This file is part of SMAP.

SMAP is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

SMAP is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with SMAP.  If not, see <http://www.gnu.org/licenses/>.

*/

/*
 * Purpose: Allow the user to select a web form in order to complete a survey
 */
"use strict";

import "./libs/bootstrap.file-input.js";
import localise from "./app/localise.js";
import globals from "./app/globals.js";
import {
	addHourglass,
	downloadFile,
	getBaseName,
	getFilesFromServer,
	getLocations,
	getLoggedInUser,
	handleLogout,
	htmlEncode,
	includeLocation,
	refreshMediaViewManage,
	refreshLocationGroups,
	removeHourglass,
	setupUserProfile,
	uploadFiles
} from "./app/common.js";

const $ = window.$;

let gUserLocale = navigator.language;
if (typeof localStorage !== "undefined") {
	try {
		gUserLocale = localStorage.getItem('user_locale') || navigator.language;
	} catch (error) {
		gUserLocale = navigator.language;
	}
}

window.gUserLocale = gUserLocale;

let gMaps,
	gMapVersion,
	gMapId,
	gTags,          // NFC tags
	gCurrentGroup,
	gIsSurvey,
	gOfflineMaps,    // Offline map layers (mbtiles) managed on the server
	gOfflineProjects; // Projects that an offline map layer can be assigned to

$(function() {

		// moment loaded via script tag for common.js

		/*
	 	 * Get the parameters
	 	 */
		var params = location.search.substring(location.search.indexOf("?") + 1);
		var pArray = params.split("&");
		var i;
		for (i = 0; i < pArray.length; i++) {
			var param = pArray[i].split("=");
			if ( param[0] === "survey" ) {
				gIsSurvey = true;
			} else if ( param[0] === "survey_name" ) {
				$('.formName').text(decodeURI(': ' + param[1]));
			}
		}

		setCustomResources();			// Apply custom javascript
		setTheme();
		localise.initLocale(gUserLocale).then(function () {
			setupUserProfile();		// After the locale is loaded, the dialogs are built with its text
			localise.setlang();		// Localise HTML
			$('#map_name').attr("placeholder", localise.set["sr_m_ph"]);
			$('#map_description').attr("placeholder", localise.set["sr_m_d"]);
			$('#mapid').attr("placeholder", localise.set["sr_m_mb"]);

			// Get the user details
			globals.gCurrentSurvey = undefined;
			getLoggedInUser(gotUser, false, false, undefined, false, false);
		});
		getLocations(loadedLocationData);

		// Set up the tabs
		$('#csvTab a').click(function (e) {
			e.preventDefault();
			window.bsTabShow(this);

			$('.resourcePanel').hide();
			$('#csvPanel').show();

			$('.upload_alert').removeClass('alert-danger').addClass('alert-success').html("");
		});
		$('#mediaTab a').click(function (e) {
			e.preventDefault();
			window.bsTabShow(this);

			$('.resourcePanel').hide();
			$('#mediaPanel').show();

			$('.upload_alert').removeClass('alert-danger').addClass('alert-success').html("");
		});
		$('#mapTab a').click(function (e) {
			e.preventDefault();
			window.bsTabShow(this);

			$('.resourcePanel').hide();
			$('#mapPanel').show();
		});
		$('#offlineMapTab a').click(function (e) {
			e.preventDefault();
			window.bsTabShow(this);

			$('.resourcePanel').hide();
			$('#offlineMapPanel').show();

			getOfflineMaps();
		});
		$('#locationTab a').click(function (e) {
			e.preventDefault();
			window.bsTabShow(this);

			$('.resourcePanel').hide();
			$('#locationPanel').show();

			$('.upload_file_msg').hide().removeClass('alert-danger').addClass('alert-success').html("");
		});

		/*
		 * Set up the offline maps tab
		 */
		$('#addOfflineMap').click(function () {
			edit_offline_map(-1);
			window.bsModalShow('#addOfflineMapPopup');
		});

		$('#saveOfflineMap').click(function () {
			saveOfflineMap();
		});

		/*
         * Set up csv tab
         */
		$('.csv-inputs').bootstrapFileInput();
		$('.upload_alert').hide().removeClass('alert-danger').addClass('alert-success').html("");

		// Open the dialog to select a new survey for upload
		$('#addCsv').click( function(e) {
			$('#uploadAction').val("add");
			$('#resourceUpload')[0].reset();
			$('.notreplace, #fileCsv').show();
			$('#fileMedia').hide();
			$('.upload_alert').removeClass('alert-danger').addClass('alert-success').html("");
			window.bsModalShow('#fileAddPopup');
		});

		// Open the dialog to select a new survey for upload
		$('#addMedia').click( function(e) {
			$('#uploadAction').val("add");
			$('#resourceUpload')[0].reset();
			$('.notreplace, #fileMedia').show();
			$('#fileCsv').hide();
			$('.upload_alert').removeClass('alert-danger').addClass('alert-success').html("");
			window.bsModalShow('#fileAddPopup');
		});

		/*
         * Uploading of media files
         */
		$('#itemName').keydown(function(){
			$('.upload_alert').removeClass('alert-danger').addClass('alert-success').html("");
		});

		// Change function on media file selected
		$('#fileCsv, #fileMedia').change(function(){
			var $this = $(this);
			var itemName = $('#itemName').val();
			var fileName = $this[0].files[0].name;

			$('.upload_alert').hide();

			if(!itemName || itemName.trim().length === 0) {
				$('#itemName').val(getBaseName(fileName));
			}
		});

		// Upload a single media or CSV File
		$('#submitResourceFile').click( function(e) {
			$('#submitResourceFile').prop("disabled", true);  // debounce
			uploadResourceFile();
		});

		/*
         * Set up media tab
         */
		$('.media-inputs').bootstrapFileInput();

		// Respond to file upload
		$('.submitMedia').addClass('disabled');
		$('#submitMedia').click( function() {
			if(!$('#submitMedia').hasClass('disabled')) {
				uploadFiles('/surveyKPI/upload/media', "mediaupload", refreshMediaViewManage);
			}
		});

		// Respond to location upload
		$('.upload_file_msg').hide();
		$('#uploadLocationFiles').click( function() {
			$('.upload_file_msg').hide();
			window.bsModalShow('#fileAddLocations');
		});
		$('#submitLocationFile').click( function(){
			uploadFiles('/surveyKPI/tasks/locations/upload', "locationsUpload", loadedLocationData);
		});

		// Respond to location download
		$('#downloadLocationFiles').click( function() {
			$('.upload_file_msg').hide();
			if(!$('#downloadLocationFiles').hasClass('disabled')) {
				downloadFile('/surveyKPI/tasks/locations/download');
			}
		});

		$('#location_group').change(function() {
			refreshLocationView();
		});
		$('#includeNfc, #includeGeo').change(function() {
			gCurrentGroup = refreshLocationGroups(gTags, false, gCurrentGroup);
			refreshLocationView();
		});

		/*
         * Set up maps tab
         */
		$('#addMap').click(function(){
			edit_map();
			window.bsModalShow('#addMapPopup');
		});

		// Enable the save notifications function
		$('#saveMap').click(function(){saveMap();});

		// Respond to change of map type
		$(".vector_only").hide();
		$('#map_type').change(function(){
			showMapDialogSections($(this));
		});
		getMaps();

		/*
		 * Set up the interface data tab: reference data read from SharePoint, DHIS2 or WFP
		 */
		$('#ifResTab a').click(function(e) {
			e.preventDefault();
			window.bsTabShow(this);
			$('.resourcePanel').hide();
			$('#ifResPanel').show();
			getIfResources();
		});
		$('#addIfRes').click(function() {
			editIfResource(-1);
		});
		$('#saveIfRes').click(function() {
			saveIfResource();
		});
		$('#ir_interface').change(function() {
			irInterfaceChanged();
		});
		$('#ir_smap_name').on('input', function() {
			irNamePreview();
		});
		$('#ir_dh_type').change(function() {
			irDhis2TypeChanged();
		});
		$('#ir_wfp_resource').change(function() {
			irLoadWfpPaths();
		});
		$('#ir_body').on('click', '.ir_edit', function() {
			editIfResource($(this).data('idx'));
		}).on('click', '.ir_data', function() {
			showIfResourceData(gIfResources[$(this).data('idx')]);
		}).on('click', '.ir_sync', function() {
			syncIfResource(gIfResources[$(this).data('idx')]);
		}).on('click', '.ir_del', function() {
			deleteIfResource(gIfResources[$(this).data('idx')]);
		});

		/*
         * Set up location tabs
         */
		$('#addNfc').click(function(){
			window.bsModalShow('#addMapPopup');
		});

		$('.vector-data-inputs').bootstrapFileInput();
		$('.vector-style-inputs').bootstrapFileInput();

	});

	/*
	Once we know the user and the current survey get the media files
	 */
	function gotUser() {
		/*
		 * Update menus
		 * Do it here as menus will have been set automatically according to security privileges
		 */
		if(gIsSurvey) {
			$('#mapTab, #locationTab, #ifResTab').hide();
			$('#m_monitor, #m_tm, #m_user, #m_settings, #m_logs').hide();
			$('#m_form').show();
			$('#page_title').text(localise.set["sr_sm"]);
		}

		// Get the files
		getFilesFromServer(gIsSurvey ? globals.gCurrentSurvey : 0, refreshMediaViewManage, false);
	}
	function showMapDialogSections(type) {
		if(type === "mapbox") {
			$(".mapbox_only").show();
			$(".vector_only").hide();
		} else {
			$(".vector_only").show();
			$(".mapbox_only").hide();
		}
	}

	/*
     * Open a map for editing or create a new map
     */
	function edit_map(idx) {

		var map,
			title = localise.set["msg_add_map"];

		document.getElementById("map_edit_form").reset();

		if(typeof idx !== "undefined") {
			map = gMaps[idx];

			title = localise.set["msg_edit_map"],

				$('#map_name').val(map.name);
			$('#map_type').val(map.type);
			$('#map_description').val(map.description);

			$('#map_zoom').val(map.config.zoom);
			$('#mapid').val(map.config.mapid);
			$('#vector_data').val(map.config.vectorData);
			$('#style_data').val(map.config.styleData);

			gMapVersion = map.version;
			gMapId = map.id;
		} else {
			gMapVersion = 1;
			gMapId = -1;
		}

		showMapDialogSections($('#map_type').val())
		$('#addMapLabel').html(title);

	}

	/*
     * Save a map
     */
	function saveMap() {

		var map,
			url = "/surveyKPI/shared/maps",
			mapString;

		map = {};
		map.name = $('#map_name').val();
		map.type = $('#map_type').val();
		map.description = $('#map_description').val();
		map.config = {};
		map.config.zoom = $('#map_zoom').val();
		map.config.mapid = $('#mapid').val();
		map.config.vectorData = $('#vector_data').val();
		map.config.styleData = $('#style_data').val();

		map.version = gMapVersion;
		map.id = gMapId;

		mapString = JSON.stringify(map);
		addHourglass();
		$.ajax({
			type: "POST",
			async: false,
			cache: false,
			url: url,
			contentType: "application/x-www-form-urlencoded ",
			data: { map: mapString },
			success: function(data, status) {
				removeHourglass();
				getMaps();
				window.bsModalHide('#addMapPopup');
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["msg_err_save"] + " " + xhr.responseText);	// alerts htmlencode
				}
			}
		});


	}

	/*
     * Get the shared maps from the server
     */
	function getMaps() {

		var url="/surveyKPI/shared/maps/";

		addHourglass();
		$.ajax({
			url: url,
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				gMaps = data;
				updateMapList(data);
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					console.log("Error: Failed to get list of maps: " + err);
				}
			}
		});

	}


	/*
     * Update the list of maps
     */
	function updateMapList(data) {

		var $selector=$('#map_list'),
			i,
			h = [],
			idx = -1;

		h[++idx] = '<thead>';
		h[++idx] = '<tr>';
		h[++idx] = '<th>' + localise.set["c_name"] + '</th>';
		h[++idx] = '<th>' + localise.set["c_type"] + '</th>';
		h[++idx] = '<th>' + localise.set["c_desc"] + '</th>';
		h[++idx] = '<th>' + localise.set["c_details"] + '</th>';
		h[++idx] = '<th><span class="visually-hidden">' + localise.set["c_action"] + '</span></th>';
		h[++idx] = '</tr>';
		h[++idx] = '</thead>';
		h[++idx] = '<tbody class="table-striped">';

		for(i = 0; i < data.length; i++) {

			h[++idx] = '<tr>';

			// name
			h[++idx] = '<td>';
			h[++idx] = htmlEncode(data[i].name);
			h[++idx] = '</td>';

			// type
			h[++idx] = '<td>';
			h[++idx] = htmlEncode(data[i].type);
			h[++idx] = '</td>';

			// description
			h[++idx] = '<td>';
			h[++idx] = htmlEncode(data[i].desc);
			h[++idx] = '</td>';

			// details
			h[++idx] = '<td>';

			h[++idx] = htmlEncode(data[i].config.zoom + " levels");
			if(data[i].type === "mapbox" && data[i].config.mapid) {
				h[++idx] = htmlEncode(", Mapbox Id: " + data[i].config.mapid);
			}
			if(data[i].type === "vector" && data[i].config.vectorData) {
				h[++idx] = htmlEncode(", Vector file: " + data[i].config.vectorData);
			}
			if(data[i].type === "vector" && data[i].config.styleData) {
				h[++idx] = htmlEncode(", styled by " + data[i].config.styleData);
			}
			h[++idx] = '</td>';

			// actions
			h[++idx] = '<td>';

			h[++idx] = '<button type="button" data-idx="';
			h[++idx] = i;
			h[++idx] = '" class="btn btn-info mx-2 btn-sm edit_map warning">';
			h[++idx] = '<i class="far fa-edit"></i></button>';

			h[++idx] = '<button type="button" data-idx="';
			h[++idx] = i;
			h[++idx] = '" class="btn btn-danger mx-2 btn-sm rm_map danger">';
			h[++idx] = '<i class="fas fa-trash-alt"></i></button>';

			h[++idx] = '</td>';
			// end actions

			h[++idx] = '</tr>';
		}
		h[++idx] = '</tbody>';

		$selector.empty().append(h.join(''));

		$(".rm_map", $selector).click(function(){
			var idx = $(this).data("idx");
			delete_map(gMaps[idx].id);
		});

		$(".edit_map", $selector).click(function(){
			var idx = $(this).data("idx");
			edit_map(idx);
			window.bsModalShow('#addMapPopup');
		});

	}

	/*
     * Delete a shared map
     */
	function delete_map(id) {

		addHourglass();
		$.ajax({
			type: "DELETE",
			async: false,
			url: "/surveyKPI/shared/maps/" + id,
			success: function(data, status) {
				removeHourglass();
				getMaps();
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["msg_err_del"] + " " + xhr.responseText);	// alerts htmlencode
				}
			}
		});
	}

	/*
	 * Get the offline map layers from the server.  The list of users is fetched at the same
	 * time so the edit dialog can show who each layer is assigned to.
	 */
	function getOfflineMaps() {

		addHourglass();
		$.ajax({
			url: "/surveyKPI/shared/offlinemaps",
			dataType: 'json',
			cache: false,
			success: function (data) {
				removeHourglass();
				gOfflineMaps = data;
				updateOfflineMapList(data);
			},
			error: function (xhr, textStatus, err) {
				removeHourglass();
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				}
				console.log("Error: Failed to get offline maps: " + err);
			}
		});

		// This page does not load the project list on startup so it is fetched here
		if (!gOfflineProjects) {
			$.ajax({
				url: "/surveyKPI/projectList",
				dataType: 'json',
				cache: false,
				success: function (data) {
					gOfflineProjects = data;
					updateOfflineMapList(gOfflineMaps || []);   // Project names are now known
				},
				error: function () {
					gOfflineProjects = [];
				}
			});
		}
	}

	/*
	 * Show the offline map layers
	 */
	function updateOfflineMapList(data) {

		var $selector = $('#offline_map_list'),
			i,
			h = [],
			idx = -1;

		h[++idx] = '<thead>';
		h[++idx] = '<tr>';
		h[++idx] = '<th>' + localise.set["c_name"] + '</th>';
		h[++idx] = '<th>' + localise.set["c_desc"] + '</th>';
		h[++idx] = '<th>' + localise.set["c_size"] + '</th>';
		h[++idx] = '<th>' + localise.set["c_projects"] + '</th>';
		h[++idx] = '<th>' + localise.set["c_devices"] + '</th>';
		h[++idx] = '<th><span class="visually-hidden">' + localise.set["c_action"] + '</span></th>';
		h[++idx] = '</tr>';
		h[++idx] = '</thead>';
		h[++idx] = '<tbody class="table-striped">';

		for (i = 0; i < data.length; i++) {

			h[++idx] = '<tr>';

			h[++idx] = '<td>';
			h[++idx] = htmlEncode(data[i].name);
			h[++idx] = '</td>';

			h[++idx] = '<td>';
			h[++idx] = htmlEncode(data[i].description || '');
			h[++idx] = '</td>';

			h[++idx] = '<td>';
			h[++idx] = htmlEncode(humanSize(data[i].size));
			h[++idx] = '</td>';

			h[++idx] = '<td>';
			h[++idx] = htmlEncode(projectNames(data[i].projects));
			h[++idx] = '</td>';

			// Devices that have reported holding the current version of this layer
			h[++idx] = '<td>';
			h[++idx] = htmlEncode(String(data[i].devices || 0));
			h[++idx] = '</td>';

			h[++idx] = '<td>';
			h[++idx] = '<button type="button" data-idx="' + i +
				'" class="btn btn-info mx-2 btn-sm edit_offline_map warning"><i class="far fa-edit"></i></button>';
			h[++idx] = '<button type="button" data-idx="' + i +
				'" class="btn btn-danger mx-2 btn-sm rm_offline_map danger"><i class="fas fa-trash-alt"></i></button>';
			h[++idx] = '</td>';

			h[++idx] = '</tr>';
		}
		h[++idx] = '</tbody>';

		$selector.empty().append(h.join(''));

		$(".rm_offline_map", $selector).click(function () {
			var idx = $(this).data("idx");
			if (confirm(localise.set["msg_offline_map_del"])) {
				delete_offline_map(gOfflineMaps[idx].id);
			}
		});

		$(".edit_offline_map", $selector).click(function () {
			var idx = $(this).data("idx");
			edit_offline_map(idx);
			window.bsModalShow('#addOfflineMapPopup');
		});
	}

	/*
	 * Populate the offline map dialog.  Pass -1 to add a new layer.
	 */
	function edit_offline_map(idx) {

		var layer = idx >= 0 ? gOfflineMaps[idx] : undefined,
			assignedProjects = layer && layer.projects ? layer.projects : [],
			h = [],
			i,
			hIdx = -1;

		$('#offline_map_id').val(layer ? layer.id : 0);
		$('#offline_map_name').val(layer ? layer.name : '');
		$('#offline_map_description').val(layer ? layer.description : '');
		$('#offline_map_file').val('');
		$('#offline_map_alert').hide().html('');
		$('#offline_map_progress').hide();
		$('#offline_map_progress_bar').css('width', '0%').html('0%');

		if (gOfflineProjects) {
			for (i = 0; i < gOfflineProjects.length; i++) {
				var pChecked = assignedProjects.indexOf(gOfflineProjects[i].id) >= 0 ? ' checked="checked"' : '';
				h[++hIdx] = '<div class="form-check">';
				h[++hIdx] = '<input class="form-check-input offline_map_project" type="checkbox" value="';
				h[++hIdx] = gOfflineProjects[i].id;
				h[++hIdx] = '" id="oml_project_' + i + '"' + pChecked + '>';
				h[++hIdx] = '<label class="form-check-label" for="oml_project_' + i + '">';
				h[++hIdx] = htmlEncode(gOfflineProjects[i].name);
				h[++hIdx] = '</label>';
				h[++hIdx] = '</div>';
			}
		}
		$('#offline_map_projects').empty().append(h.join(''));
	}

	/*
	 * Show the names of the projects a layer is assigned to
	 */
	function projectNames(ids) {

		var names = [],
			i,
			j;

		if (!ids || !gOfflineProjects) {
			return '';
		}
		for (i = 0; i < ids.length; i++) {
			for (j = 0; j < gOfflineProjects.length; j++) {
				if (gOfflineProjects[j].id === ids[i]) {
					names.push(gOfflineProjects[j].name);
					break;
				}
			}
		}
		return names.join(', ');
	}

	/*
	 * Save an offline map layer.  The file can be hundreds of megabytes so the upload is sent
	 * with XMLHttpRequest in order to report progress.
	 */
	function saveOfflineMap() {

		var id = $('#offline_map_id').val(),
			name = $('#offline_map_name').val(),
			projects = [],
			formData = new FormData(),
			file = $('#offline_map_file')[0].files[0];

		if (!name) {
			$('#offline_map_alert').show().html(localise.set["msg_val_name"] || "A name is required");
			return;
		}
		if (id <= 0 && !file) {
			$('#offline_map_alert').show().html(localise.set["msg_offline_map_file"]);
			return;
		}

		$('.offline_map_project:checked').each(function () {
			projects.push(parseInt($(this).val(), 10));
		});

		// Fields are added before the file so the server has them while the upload streams
		formData.append('id', id);
		formData.append('name', name);
		formData.append('description', $('#offline_map_description').val());
		formData.append('projects', JSON.stringify(projects));
		if (file) {
			formData.append('file', file);
		}

		var xhr = new XMLHttpRequest();
		xhr.open('POST', '/surveyKPI/shared/offlinemaps', true);
		xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');

		$('#offline_map_alert').hide().html('');
		$('#saveOfflineMap').prop('disabled', true);

		if (file) {
			$('#offline_map_progress').show();
			xhr.upload.onprogress = function (e) {
				if (e.lengthComputable) {
					var pc = Math.round((e.loaded / e.total) * 100);
					$('#offline_map_progress_bar').css('width', pc + '%').html(pc + '%');
				}
			};
		}

		xhr.onload = function () {
			$('#saveOfflineMap').prop('disabled', false);
			$('#offline_map_progress').hide();
			if (xhr.status === 200) {
				window.bsModalHide('#addOfflineMapPopup');
				getOfflineMaps();
			} else if (xhr.status === 409) {
				$('#offline_map_alert').show().html(localise.set["msg_dup"] || "That name is already in use");
			} else {
				$('#offline_map_alert').show().html(htmlEncode(xhr.responseText || xhr.statusText));
			}
		};

		xhr.onerror = function () {
			$('#saveOfflineMap').prop('disabled', false);
			$('#offline_map_progress').hide();
			$('#offline_map_alert').show().html(localise.set["msg_err_upload"] || "Upload failed");
		};

		xhr.send(formData);
	}

	/*
	 * Delete an offline map layer
	 */
	function delete_offline_map(id) {

		addHourglass();
		$.ajax({
			type: "DELETE",
			url: "/surveyKPI/shared/offlinemaps/" + id,
			success: function () {
				removeHourglass();
				getOfflineMaps();
			},
			error: function (xhr, textStatus, err) {
				removeHourglass();
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				}
				alert(localise.set["msg_err_del"] + " " + xhr.responseText);
			}
		});
	}

	/*
	 * Show a file size in units that a person can read
	 */
	function humanSize(bytes) {
		if (!bytes) {
			return '';
		}
		var units = ['B', 'KB', 'MB', 'GB'],
			i = 0,
			size = bytes;
		while (size >= 1024 && i < units.length - 1) {
			size = size / 1024;
			i++;
		}
		return (i === 0 ? size : size.toFixed(1)) + ' ' + units[i];
	}

	/*
     * Show the NFC tags
     */
	function loadedLocationData(tags) {

		gTags = tags;
		gCurrentGroup = refreshLocationGroups(gTags, false, gCurrentGroup);
		refreshLocationView();
	}

	function refreshLocationView() {

		var i,
			survey = globals.model.survey,
			$element,
			h = [],
			idx = -1,
			currentGroup = $('#location_group').val();

		var includeNfc = $('#includeNfc').prop('checked'),
			includeGeo = $('#includeGeo').prop('checked');

		if(gTags) {

			$element = $('#locationList');


			for(i = 0; i < gTags.length; i++){

				if(currentGroup === gTags[i].group) {

					if(includeLocation(includeNfc, includeGeo, gTags[i].uid, gTags[i].lat, gTags[i].lon)) {
						h[++idx] = '<tr>';

						h[++idx] = '<td>';
						h[++idx] = htmlEncode(gTags[i].group);
						h[++idx] = '</td>';

						h[++idx] = '<td>';
						h[++idx] = htmlEncode(gTags[i].uid);
						h[++idx] = '</td>';

						h[++idx] = '<td>';
						h[++idx] = htmlEncode(gTags[i].name);
						h[++idx] = '</td>';

						h[++idx] = '<td>';
						h[++idx] = gTags[i].lat == "0" ? '' : htmlEncode(gTags[i].lat);
						h[++idx] = '</td>';

						h[++idx] = '<td>';
						h[++idx] = gTags[i].lon == "0" ? '' : htmlEncode(gTags[i].lon);
						h[++idx] = '</td>';

						h[++idx] = '</tr>';
					}
				}

			}

			$element.html(h.join(""));
		}
	}

	// -------------------------------------------------------------------------
	// Interface data: reference data read from an interface and cached as CSV
	// Everything shown came from the server or another system, so it is encoded or set as text
	// -------------------------------------------------------------------------

	let gIfResources = [];
	let gInterfaces = [];
	let gIfResEditIdx = -1;

	function getIfResources() {
		addHourglass();
		$.ajax({
			url: '/surveyKPI/interfaces/resources',
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					gIfResources = data || [];
					updateIfResourceTable();
				}
			},
			error: function(xhr) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if(xhr.readyState !== 0 && xhr.status !== 0) {
						console.log("Error getting interface data: " + xhr.responseText);
					}
				}
			}
		});
	}

	function getInterfaces(callback) {
		$.ajax({
			url: '/surveyKPI/interfaces',
			dataType: 'json',
			cache: false,
			success: function(data) {
				if(handleLogout(data)) {
					gInterfaces = data || [];
					callback();
				}
			},
			error: function(xhr) {
				if(handleLogout(xhr.responseText)) {
					alert(xhr.responseText || localise.set["c_error"]);
				}
			}
		});
	}

	function interfaceTypeLabel(type) {
		if(type === 'sharepoint') {
			return localise.set["u_sharepoint"];
		} else if(type === 'dhis2') {
			return localise.set["c_dhis2"];
		} else if(type === 'wfp_gateway') {
			return localise.set["u_wfp_gateway"];
		}
		return type;
	}

	function resourceLabel(r) {
		if(r.interface_type === 'dhis2') {
			return r.resource === 'optionset' ? localise.set["u_dh_type_optionset"] : localise.set["u_dh_type_orgunits"];
		} else if(r.interface_type === 'wfp_gateway') {
			let label = r.resource === 'locations' ? localise.set["u_wfp_locations"] : localise.set["u_wfp_datalink"];
			return label + (r.params && r.params.path ? ': ' + r.params.path : '');
		}
		return r.resource || '';
	}

	function updateIfResourceTable() {
		let h = [], idx = -1;
		for(let i = 0; i < gIfResources.length; i++) {
			let r = gIfResources[i];
			h[++idx] = '<tr>';
			h[++idx] = '<td><code>' + htmlEncode(r.file_name) + '</code></td>';
			h[++idx] = '<td>' + htmlEncode(r.interface_name) + '</td>';
			h[++idx] = '<td>' + htmlEncode(resourceLabel(r)) + '</td>';
			h[++idx] = '<td>' + (r.row_count ? htmlEncode(String(r.row_count)) : '-') + '</td>';
			h[++idx] = '<td>' + htmlEncode(String(r.refresh_minutes)) + '</td>';
			// The result matters as much as the time, a sync that failed says why here
			h[++idx] = '<td>' + (r.last_sync ? htmlEncode(r.last_sync) : '-')
					+ (r.last_sync_result && r.last_sync_result !== 'OK'
						? '<br><span class="text-danger">' + htmlEncode(r.last_sync_result) + '</span>' : '')
					+ '</td>';
			h[++idx] = '<td>' + (r.enabled ? '<i class="fas fa-check text-success"></i>' : '') + '</td>';
			h[++idx] = '<td class="text-nowrap">';
			h[++idx] = '<button type="button" data-idx="' + i + '" class="btn btn-info btn-sm mx-1 ir_edit"><i class="far fa-edit"></i></button>';
			h[++idx] = '<button type="button" data-idx="' + i + '" class="btn btn-secondary btn-sm mx-1 ir_data"><i class="fas fa-list"></i></button>';
			h[++idx] = '<button type="button" data-idx="' + i + '" class="btn btn-primary btn-sm mx-1 ir_sync" title="' + htmlEncode(localise.set["u_sp_sync_now"]) + '"><i class="fas fa-sync-alt"></i></button>';
			h[++idx] = '<button type="button" data-idx="' + i + '" class="btn btn-danger btn-sm mx-1 ir_del"><i class="fas fa-trash-alt"></i></button>';
			h[++idx] = '</td>';
			h[++idx] = '</tr>';
		}
		$('#ir_body').html(h.join(''));
	}

	/*
	 * Open the editor, idx -1 for a new resource.  The interfaces are read first, the choices
	 * that follow depend on which one is picked
	 */
	function editIfResource(idx) {
		getInterfaces(function() {
			let r = idx >= 0 ? gIfResources[idx] : undefined;
			gIfResEditIdx = idx;
			$('#ir_edit_alert').hide();

			let $sel = $('#ir_interface').empty();
			gInterfaces.forEach(function(i) {
				$sel.append($('<option>').val(i.id).text(i.name + ' (' + interfaceTypeLabel(i.type) + ')'));
			});
			if(!gInterfaces.length) {
				$('#ir_edit_alert').text(localise.set["u_int_none"]).show();
			}

			let p = (r && r.params) || {};
			$('#ir_interface').val(r ? r.interface_id : (gInterfaces.length ? gInterfaces[0].id : ''));
			$('#ir_smap_name').val(r ? r.smap_name : '');
			$('#ir_refresh_minutes').val(r ? r.refresh_minutes : 1440);
			$('#ir_enabled').prop('checked', r ? r.enabled : true);
			$('#ir_dh_type').val(r && r.interface_type === 'dhis2' ? r.resource : 'orgunits');
			$('#ir_dh_ou_filter').val(p.ou_filter || '');
			$('#ir_wfp_resource').val(r && r.interface_type === 'wfp_gateway' ? r.resource : 'datalink');

			irInterfaceChanged(r);
			window.bsModalShow('#irEditPopup');
		});
	}

	function selectedInterface() {
		let id = parseInt($('#ir_interface').val(), 10);
		return gInterfaces.find(function(i) { return i.id === id; });
	}

	function irNamePreview() {
		let i = selectedInterface();
		$('#ir_name_preview').text((i ? i.name : '') + '_' + $('#ir_smap_name').val().trim());
	}

	function irInterfaceChanged(r) {
		let i = selectedInterface();
		$('.ir_fields').hide();
		irNamePreview();
		if(!i) {
			return;
		}
		$('.ir_' + i.type).show();
		let p = (r && r.params) || {};
		if(i.type === 'sharepoint') {
			irLoadAvailable(i, undefined, $('#ir_sp_list'), r ? r.resource : undefined, function(v) {
				return {value: v, label: v};
			});
		} else if(i.type === 'dhis2') {
			irDhis2TypeChanged(p.dhis2_ref);
		} else if(i.type === 'wfp_gateway') {
			irLoadWfpPaths(p.path);
		}
	}

	function irDhis2TypeChanged(selectedRef) {
		if($('#ir_dh_type').val() === 'optionset') {
			$('#ir_dh_ou_filter_row').hide();
			$('#ir_dh_optionset_row').show();
			irLoadAvailable(selectedInterface(), undefined, $('#ir_dh_optionset'), selectedRef, function(os) {
				return {value: os.uid, label: os.name + (os.code ? ' (' + os.code + ')' : '')};
			});
		} else {
			$('#ir_dh_optionset_row').hide();
			$('#ir_dh_ou_filter_row').show();
		}
	}

	function irLoadWfpPaths(selectedPath) {
		irLoadAvailable(selectedInterface(), $('#ir_wfp_resource').val(), $('#ir_wfp_path'), selectedPath, function(p) {
			return {value: p, label: p === '' ? '(' + localise.set["c_all"] + ')' : p};
		});
	}

	/*
	 * Ask the other system what it offers, so the user picks rather than types
	 */
	function irLoadAvailable(i, resource, $sel, selected, toOption) {
		$sel.empty();
		if(!i) {
			return;
		}
		$.ajax({
			url: '/surveyKPI/interfaces/resources/available/' + encodeURIComponent(i.id)
				+ (resource ? '?resource=' + encodeURIComponent(resource) : ''),
			dataType: 'json',
			cache: false,
			success: function(data) {
				if(handleLogout(data)) {
					(data || []).forEach(function(item) {
						let o = toOption(item);
						$sel.append($('<option>').val(o.value).text(o.label));
					});
					if(typeof selected !== 'undefined' && selected !== null) {
						if($sel.find('option').filter(function() { return this.value === selected; }).length === 0) {
							$sel.append($('<option>').val(selected).text(selected));
						}
						$sel.val(selected);
					}
				}
			},
			error: function(xhr) {
				if(handleLogout(xhr.responseText)) {
					// Usually the connection is not set up or not reachable.  Say which
					$('#ir_edit_alert').text(xhr.responseText || localise.set["c_error"]).show();
					if(typeof selected !== 'undefined' && selected !== null) {
						$sel.append($('<option>').val(selected).text(selected)).val(selected);
					}
				}
			}
		});
	}

	function saveIfResource() {
		let i = selectedInterface();
		if(!i) {
			return;
		}
		let r = {
			interface_id: i.id,
			smap_name: $('#ir_smap_name').val().trim(),
			refresh_minutes: parseInt($('#ir_refresh_minutes').val(), 10) || 1440,
			enabled: $('#ir_enabled').prop('checked'),
			params: {}
		};
		// Each type carries only what it needs, so an old value cannot linger after a change
		if(i.type === 'sharepoint') {
			r.resource = $('#ir_sp_list').val();
		} else if(i.type === 'dhis2') {
			r.resource = $('#ir_dh_type').val();
			if(r.resource === 'optionset') {
				r.params.dhis2_ref = $('#ir_dh_optionset').val();
			} else {
				r.params.ou_filter = $('#ir_dh_ou_filter').val().trim();
			}
		} else if(i.type === 'wfp_gateway') {
			r.resource = $('#ir_wfp_resource').val();
			r.params.path = $('#ir_wfp_path').val() || '';
		}

		let existing = gIfResEditIdx >= 0 ? gIfResources[gIfResEditIdx] : undefined;
		$('#ir_edit_alert').hide();
		addHourglass();
		$.ajax({
			type: existing ? 'PUT' : 'POST',
			url: '/surveyKPI/interfaces/resources' + (existing ? '/' + encodeURIComponent(existing.id) : ''),
			contentType: 'application/json',
			data: JSON.stringify(r),
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					window.bsModalHide('#irEditPopup');
					getIfResources();
				}
			},
			error: function(xhr) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					$('#ir_edit_alert').text(localise.set["msg_err_save"] + " " + (xhr.responseText || '')).show();
				}
			}
		});
	}

	function deleteIfResource(r) {
		if(!r || !confirm(localise.set["msg_confirm_del"] + ' ' + r.file_name + '?')) {
			return;
		}
		addHourglass();
		$.ajax({
			type: 'DELETE',
			url: '/surveyKPI/interfaces/resources/' + encodeURIComponent(r.id),
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					getIfResources();
				}
			},
			error: function(xhr) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					alert(localise.set["msg_err_del"] + " " + xhr.responseText);
				}
			}
		});
	}

	/*
	 * A sync can fail for reasons the user can act on, a missing connection or a filter that
	 * matches nothing, so show the reason from the server rather than a generic failure
	 */
	function syncIfResource(r) {
		if(!r) {
			return;
		}
		$('#ir_sync_msg').hide();
		addHourglass();
		$.ajax({
			type: 'POST',
			url: '/surveyKPI/interfaces/resources/' + encodeURIComponent(r.id) + '/sync',
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					let count = '';
					try {
						let result = (typeof data === 'object') ? data : JSON.parse(data);
						count = ' ' + result.count + ' ' + localise.set["c_records"];
					} catch(e) {}
					$('#ir_sync_msg').removeClass('alert-danger').addClass('alert-success')
						.text(localise.set["c_success"] + count).show();
					getIfResources();
				}
			},
			error: function(xhr) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					$('#ir_sync_msg').removeClass('alert-success').addClass('alert-danger')
						.text(xhr.responseText || localise.set["msg_err_sp_sync"]).show();
					getIfResources();		// The failure is recorded against the resource
				}
			}
		});
	}

	/*
	 * The columns are generated from the other system, so they cannot be guessed when writing a
	 * choice filter.  Showing the data is the quickest way to find out what to filter on
	 */
	function showIfResourceData(r) {
		if(!r) {
			return;
		}
		addHourglass();
		$.ajax({
			url: '/surveyKPI/interfaces/resources/' + encodeURIComponent(r.id) + '/data',
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(!handleLogout(data)) {
					return;
				}
				$('#dh_data_title').text(data.name);
				let shown = (data.rows || []).length;
				$('#dh_data_summary').text(shown
					? shown + ' / ' + data.total + ' ' + localise.set["c_records"]
					: localise.set["c_none"]);

				let head = [], idx = -1;
				(data.columns || []).forEach(function(c) {
					head[++idx] = '<th>' + htmlEncode(c) + '</th>';
				});
				$('#dh_data_head').html(head.join(''));

				let body = [], bidx = -1;
				(data.rows || []).forEach(function(row) {
					body[++bidx] = '<tr>';
					row.forEach(function(v) {
						body[++bidx] = '<td>' + htmlEncode(v) + '</td>';
					});
					body[++bidx] = '</tr>';
				});
				$('#dh_data_body').html(body.join(''));
				window.bsModalShow('#irDataPopup');
			},
			error: function(xhr) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					alert(xhr.responseText || localise.set["c_error"]);
				}
			}
		});
	}


	/*
     * Upload a shared resource file
     */
	function uploadResourceFile() {

		$('.upload_alert').hide();

		if(gIsSurvey) {
			$('#surveyId').val(globals.gCurrentSurvey);
		}

		let f = document.forms.namedItem("resourceUpload");
		let formData = new FormData(f);
		let url;

		let name = $('#itemName').val();

		/*
		 * Validation
		 */
		if(!name || name.trim().length == 0) {		// Name is set
			$('.upload_alert').show().removeClass('alert-success alert-warning').addClass('alert-danger').html(localise.set["msg_val_nm"]);
			$('#submitResourceFile').prop("disabled", false);  // debounce
			return false;
		}

		if(name.indexOf('/') >= 0						// Name includes a slash
				|| name.indexOf('.') >= 0) {			// Name includes a .
			$('.upload_alert').show().removeClass('alert-success alert-warning').addClass('alert-danger').html(localise.set["msg_val_inv_nm"]);
			$('#submitResourceFile').prop("disabled", false);  // debounce
			return false;
		}

		url = '/surveyKPI/upload/media';

		addHourglass();
		$.ajax({
			url: url,
			type: 'POST',
			data: formData,
			dataType: 'json',
			cache: false,
			contentType: false,
			processData:false,
			success: function(data) {
				removeHourglass();
				$('#submitResourceFile').prop("disabled", false);  // debounce
				if(handleLogout(data)) {

					// Check for errors in the form
					if (data && data.status === "error") {
						$('.upload_alert').show().removeClass('alert-success alert-warning').addClass('alert-danger').text(data.message);
					} else {
						var surveyId = 0;
						document.forms.namedItem("resourceUpload").reset();
						if (gIsSurvey) {
							surveyId = globals.gCurrentSurvey;
						}
						getFilesFromServer(surveyId, refreshMediaViewManage, false);
						$('.upload_alert').show().removeClass('alert-danger alert-warning').addClass('alert-success').html(localise.set["t_tl"] + ": " + data.name);
					}
					$('#file').val("");     // Work around ERR_UPLOAD_FILE_CHANGED error
				}

			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					$('#submitResourceFile').prop("disabled", false);  // debounce

					if (xhr.readyState == 0 || xhr.status == 0) {
						return;  // Not an error
					} else {
						$('.upload_alert').show().removeClass('alert-success').addClass('alert-danger').html(localise.set["msg_u_f"] + ": " + htmlEncode(xhr.responseText));
						$('#file').val("");     // Work around ERR_UPLOAD_FILE_CHANGED error
					}
				}
			}
		});
	}
