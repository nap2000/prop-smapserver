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
		$('#overlayTab a').click(function (e) {
			e.preventDefault();
			window.bsTabShow(this);

			$('.resourcePanel').hide();
			$('#overlayPanel').show();

			getOverlays();
		});
		$('#addOverlay').click(function () {
			editOverlay(-1);
			window.bsModalShow('#addOverlayPopup');
		});
		$('#saveOverlay').click(function () {
			saveOverlay();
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
         * Set up SharePoint lists tab
         */
		$('#spListTab a').click(function(e) {
			e.preventDefault();
			window.bsTabShow(this);
			$('.resourcePanel').hide();
			$('#spListPanel').show();
			getSpListMaps();
		});

		$('#addSpList').click(function() {
			edit_sp_list();
			window.bsModalShow('#spListEditPopup');
		});

		$('#saveSpList').click(function() { saveSpList(); });

		/*
         * Set up DHIS2 reference data tab
         */
		$('#dhis2Tab a').click(function (e) {
			e.preventDefault();
			window.bsTabShow(this);
			$('.resourcePanel').hide();
			$('#dhis2Panel').show();
			getDhis2Maps();
		});

		$('#addDhis2Map').click(function() {
			edit_dhis2_map();
			window.bsModalShow('#dhis2MapEditPopup');
		});

		$('#saveDhis2Map').click(function() { saveDhis2Map(); });

		// Show the name a form will use, as it is typed
		$('#dh_smap_name').on('input', function() {
			$('#dh_name_preview').text($(this).val().trim());
		});

		$('#dh_resource_type').change(function() {
			dhis2TypeChanged();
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
			$('#mapTab, #locationTab, #spListTab, #dhis2Tab').hide();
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
	 * Map overlays: named polygons that dashboard maps can group their records by
	 */
	var gOverlays = [];
	function getOverlays() {
		addHourglass();
		$.ajax({
			url: "/surveyKPI/shared/overlays",
			dataType: 'json',
			cache: false,
			success: function (data) {
				removeHourglass();
				gOverlays = data || [];
				updateOverlayList(gOverlays);
			},
			error: function (xhr) {
				removeHourglass();
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				}
				alert(localise.set["c_error"] + ": " + xhr.status);
			}
		});
	}

	function updateOverlayList(data) {
		var $table = $('#overlay_list').empty(),
			$head = $('<tr></tr>'),
			$body = $('<tbody class="table-striped"></tbody>');

		$.each(["c_name", "c_desc", "c_file", "sr_ov_key", "sr_ov_features", "c_date"], function (i, k) {
			$head.append($('<th></th>').text(localise.set[k] || ""));
		});
		$head.append($('<th></th>').append($('<span class="visually-hidden"></span>').text(localise.set["c_action"])));
		$table.append($('<thead></thead>').append($head));

		$.each(data, function (i, o) {
			var $row = $('<tr></tr>'),
				$act = $('<td></td>');
			$row.append($('<td></td>').text(o.name || ""));
			$row.append($('<td></td>').text(o.description || ""));
			$row.append($('<td></td>').text(o.fileName || ""));
			$row.append($('<td></td>').text(o.keyProperty || ""));
			$row.append($('<td></td>').text(String(o.features || 0)));
			$row.append($('<td></td>').text((o.changedTs || "") + (o.changedBy ? " " + o.changedBy : "")));
			$act.append($('<a class="btn btn-secondary mx-2 btn-sm"><i class="fas fa-download"></i></a>')
				.attr('href', '/surveyKPI/shared/overlays/' + encodeURIComponent(o.id) + '/file')
				.attr('title', localise.set["c_download"] || "")
				.attr('aria-label', localise.set["c_download"] || ""));
			$act.append($('<button type="button" class="btn btn-info mx-2 btn-sm"><i class="far fa-edit"></i></button>')
				.on('click', function () {
					editOverlay(i);
					window.bsModalShow('#addOverlayPopup');
				}));
			$act.append($('<button type="button" class="btn btn-danger mx-2 btn-sm"><i class="fas fa-trash-alt"></i></button>')
				.on('click', function () {
					if (confirm(localise.set["msg_confirm_del"] + " " + o.name + "?")) {
						deleteOverlay(o.id);
					}
				}));
			$row.append($act);
			$body.append($row);
		});
		$table.append($body);
	}

	/*
	 * Populate the overlay dialog, -1 to add one
	 */
	function editOverlay(idx) {
		var o = idx >= 0 ? gOverlays[idx] : undefined,
			$key = $('#overlay_key').empty(),
			$label = $('#overlay_label').empty();

		$('#overlay_alert').hide().text("");
		$('#overlay_id').val(o ? o.id : 0);
		$('#overlay_name').val(o ? o.name : "");
		$('#overlay_description').val(o ? (o.description || "") : "");
		$('#overlay_file').val("");
		$('#overlay_preview').hide().empty();
		if (o && o.properties && o.properties.length > 0) {
			$.each(o.properties, function (i, p) {
				$key.append($('<option></option>').val(p).text(p));
				$label.append($('<option></option>').val(p).text(p));
			});
			$key.val(o.keyProperty);
			$label.val(o.labelProperty || o.keyProperty);
			$('.overlay_props').show();
			showOverlayPreview(o.id);
		} else {
			$('.overlay_props').hide();
		}
	}

	function saveOverlay() {
		var id = $('#overlay_id').val(),
			name = $('#overlay_name').val(),
			file = $('#overlay_file')[0].files[0],
			formData = new FormData();

		if (!name) {
			$('#overlay_alert').show().text(localise.set["msg_val_nm"]);
			return;
		}
		if (id <= 0 && !file) {
			$('#overlay_alert').show().text(localise.set["sr_ov_file"]);
			return;
		}
		formData.append('id', id);
		formData.append('name', name);
		formData.append('description', $('#overlay_description').val());
		if ($('.overlay_props').is(':visible')) {
			formData.append('keyProperty', $('#overlay_key').val() || "");
			formData.append('labelProperty', $('#overlay_label').val() || "");
		}
		if (file) {
			formData.append('file', file);
		}

		$('#overlay_alert').hide().text("");
		$('#saveOverlay').prop('disabled', true);
		addHourglass();
		$.ajax({
			type: "POST",
			url: "/surveyKPI/shared/overlays",
			data: formData,
			dataType: 'json',
			processData: false,
			contentType: false,
			cache: false,
			success: function (o) {
				removeHourglass();
				$('#saveOverlay').prop('disabled', false);
				getOverlays();
				if (id <= 0 && o && o.id) {
					// Show the new overlay's properties so the name and label can be chosen
					gOverlays.push(o);
					editOverlay(gOverlays.length - 1);
				} else {
					window.bsModalHide('#addOverlayPopup');
				}
			},
			error: function (xhr) {
				removeHourglass();
				$('#saveOverlay').prop('disabled', false);
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				}
				$('#overlay_alert').show().text(xhr.status === 409 ? localise.set["sr_ov_dup"]
					: (localise.set["c_error"] + ": " + (xhr.responseText || xhr.status)));
			}
		});
	}

	function deleteOverlay(id) {
		addHourglass();
		$.ajax({
			type: "DELETE",
			url: "/surveyKPI/shared/overlays/" + encodeURIComponent(id),
			success: function () {
				removeHourglass();
				getOverlays();
			},
			error: function (xhr) {
				removeHourglass();
				if (xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				}
				alert(localise.set["msg_err_del"] + " " + xhr.status);
			}
		});
	}

	/*
	 * Draw an overlay's polygons as an SVG, each named by its label when hovered
	 */
	function showOverlayPreview(id) {
		$.ajax({
			url: "/surveyKPI/shared/overlays/" + encodeURIComponent(id) + "/features",
			dataType: 'json',
			cache: false,
			success: function (fc) {
				var ns = "http://www.w3.org/2000/svg",
					minX = 180, minY = 90, maxX = -180, maxY = -90,
					features = (fc && fc.features) || [],
					rings = function (g) {
						if (!g) { return []; }
						if (g.type === "Polygon") { return g.coordinates; }
						if (g.type === "MultiPolygon") { return [].concat.apply([], g.coordinates); }
						return [];
					},
					svg, w = 700, h = 350, scale, cosLat;

				$.each(features, function (i, f) {
					$.each(rings(f.geometry), function (j, ring) {
						$.each(ring, function (k, c) {
							minX = Math.min(minX, c[0]); maxX = Math.max(maxX, c[0]);
							minY = Math.min(minY, c[1]); maxY = Math.max(maxY, c[1]);
						});
					});
				});
				if (features.length === 0 || maxX <= minX || maxY <= minY) {
					return;
				}
				cosLat = Math.cos((minY + maxY) / 2 * Math.PI / 180);
				scale = Math.min(w / ((maxX - minX) * cosLat), h / (maxY - minY));
				svg = document.createElementNS(ns, "svg");
				svg.setAttribute("viewBox", "0 0 " + w + " " + h);
				svg.setAttribute("width", "100%");
				$.each(features, function (i, f) {
					var d = "",
						path = document.createElementNS(ns, "path"),
						title = document.createElementNS(ns, "title");
					$.each(rings(f.geometry), function (j, ring) {
						$.each(ring, function (k, c) {
							d += (k === 0 ? "M" : "L") + ((c[0] - minX) * cosLat * scale).toFixed(1) + " "
								+ ((maxY - c[1]) * scale).toFixed(1);
						});
						d += "Z";
					});
					path.setAttribute("d", d);
					path.setAttribute("fill", "hsl(" + ((i * 47) % 360) + ",55%,75%)");
					path.setAttribute("stroke", "#555");
					path.setAttribute("stroke-width", "0.5");
					title.textContent = (f.properties && (f.properties.label || f.properties.key)) || "";
					path.appendChild(title);
					svg.appendChild(path);
				});
				$('#overlay_preview').empty().append(svg).show();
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
	// DHIS2 reference data
	// -------------------------------------------------------------------------

	let gDhis2Maps = [];
	let gDhis2MapEditId = -1;

	function getDhis2Maps() {
		addHourglass();
		$.ajax({
			url: '/surveyKPI/dhis2/maps',
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					gDhis2Maps = data;
					updateDhis2MapTable(data);
				}
			},
			error: function(xhr) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					if(xhr.readyState !== 0 && xhr.status !== 0) {
						console.log("Error getting DHIS2 resources: " + xhr.responseText);
					}
				}
			}
		});
	}

	function updateDhis2MapTable(data) {
		let h = [], idx = -1;
		for(let i = 0; i < data.length; i++) {
			let m = data[i];
			h[++idx] = '<tr>';
			h[++idx] = '<td><code>dhis2_' + htmlEncode(m.smap_name) + '</code></td>';
			h[++idx] = '<td>' + htmlEncode(dhis2TypeLabel(m.resource_type)) + '</td>';
			h[++idx] = '<td>' + (m.row_count ? htmlEncode(String(m.row_count)) : '-') + '</td>';
			h[++idx] = '<td>' + htmlEncode(String(m.refresh_minutes)) + '</td>';
			// The result matters as much as the time, a sync that failed says why here
			h[++idx] = '<td>' + (m.last_sync ? htmlEncode(m.last_sync) : '-')
					+ (m.last_sync_result && m.last_sync_result !== 'OK'
						? '<br><span class="text-danger">' + htmlEncode(m.last_sync_result) + '</span>' : '')
					+ '</td>';
			h[++idx] = '<td>' + (m.enabled ? '<i class="fas fa-check text-success"></i>' : '') + '</td>';
			h[++idx] = '<td class="text-nowrap">';
			h[++idx] = '<button type="button" data-idx="' + i + '" class="btn btn-info btn-sm mx-1 dh_edit_map"><i class="far fa-edit"></i></button>';
			h[++idx] = '<button type="button" data-idx="' + i + '" class="btn btn-secondary btn-sm mx-1 dh_data_map"><i class="fas fa-list"></i></button>';
			h[++idx] = '<button type="button" data-idx="' + i + '" class="btn btn-primary btn-sm mx-1 dh_sync_map" title="' + localise.set["u_sp_sync_now"] + '"><i class="fas fa-sync-alt"></i></button>';
			h[++idx] = '<button type="button" data-idx="' + i + '" class="btn btn-danger btn-sm mx-1 dh_del_map"><i class="fas fa-trash-alt"></i></button>';
			h[++idx] = '</td>';
			h[++idx] = '</tr>';
		}
		$('#dhis2_map_body').html(h.join(''));

		$('.dh_edit_map').click(function() {
			edit_dhis2_map($(this).data('idx'));
			window.bsModalShow('#dhis2MapEditPopup');
		});
		$('.dh_data_map').click(function() {
			show_dhis2_data(gDhis2Maps[$(this).data('idx')].id);
		});
		$('.dh_sync_map').click(function() {
			sync_dhis2_map(gDhis2Maps[$(this).data('idx')].id);
		});
		$('.dh_del_map').click(function() {
			delete_dhis2_map(gDhis2Maps[$(this).data('idx')].id);
		});
	}

	/*
	 * The columns are generated from the client's own DHIS2 level names and group set codes, so
	 * they cannot be guessed when writing a choice filter.  Showing the data is the quickest way
	 * to find out what to filter on
	 */
	function show_dhis2_data(id) {
		addHourglass();
		$.ajax({
			url: '/surveyKPI/dhis2/maps/' + id + '/data',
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

				window.bsModalShow('#dhis2DataPopup');
			},
			error: function(xhr) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					alert(xhr.responseText || localise.set["c_error"]);
				}
			}
		});
	}

	function dhis2TypeLabel(type) {
		if(type === 'optionset') {
			return localise.set["u_dh_type_optionset"];
		}
		return localise.set["u_dh_type_orgunits"];
	}

	/*
	 * Each resource type needs different details, so only the relevant ones are shown
	 */
	function dhis2TypeChanged(selectedRef) {
		let type = $('#dh_resource_type').val();
		if(type === 'optionset') {
			$('#dh_ou_filter_row').hide();
			$('#dh_optionset_row').show();
			loadDhis2OptionSets(selectedRef);
		} else {
			$('#dh_optionset_row').hide();
			$('#dh_ou_filter_row').show();
		}
	}

	/*
	 * The option sets are read from the client's DHIS2, so the user chooses from a list rather
	 * than having to know an identifier
	 */
	function loadDhis2OptionSets(selectedRef) {
		$.ajax({
			url: '/surveyKPI/dhis2/server/optionsets',
			dataType: 'json',
			cache: false,
			success: function(data) {
				if(handleLogout(data)) {
					let $sel = $('#dh_optionset').empty();
					(data || []).forEach(function(os) {
						let label = os.name + (os.code ? ' (' + os.code + ')' : '');
						$sel.append($('<option>').val(os.uid).text(label));
					});
					if(selectedRef) {
						$sel.val(selectedRef);
					}
				}
			},
			error: function(xhr) {
				if(handleLogout(xhr.responseText)) {
					// Usually no connection set up, or DHIS2 unreachable.  Say which
					$('#dh_optionset').empty();
					$('#dh_sync_msg')
						.removeClass('alert-success').addClass('alert-danger')
						.text(xhr.responseText || localise.set["c_error"])
						.show();
				}
			}
		});
	}

	function edit_dhis2_map(idx) {
		$('#dh_sync_msg').hide();
		if(typeof idx !== 'undefined') {
			let m = gDhis2Maps[idx];
			$('#dh_resource_type').val(m.resource_type || 'orgunits');
			$('#dh_smap_name').val(m.smap_name);
			$('#dh_ou_filter').val(m.ou_filter || '');
			$('#dh_refresh_minutes').val(m.refresh_minutes);
			$('#dh_map_enabled').prop('checked', m.enabled);
			$('#dh_name_preview').text(m.smap_name);
			gDhis2MapEditId = m.id;
			dhis2TypeChanged(m.dhis2_ref);
		} else {
			$('#dh_resource_type').val('orgunits');
			$('#dh_smap_name').val('');
			$('#dh_ou_filter').val('');
			$('#dh_refresh_minutes').val(1440);
			$('#dh_map_enabled').prop('checked', true);
			$('#dh_name_preview').text('');
			gDhis2MapEditId = -1;
			dhis2TypeChanged();
		}
	}

	function saveDhis2Map() {
		let type = $('#dh_resource_type').val();
		let m = {
			id: gDhis2MapEditId,
			smap_name: $('#dh_smap_name').val().trim(),
			resource_type: type,
			// Each type carries only what it needs, so an old value cannot linger after a change
			dhis2_ref: type === 'optionset' ? $('#dh_optionset').val() : '',
			ou_filter: type === 'orgunits' ? $('#dh_ou_filter').val().trim() : '',
			refresh_minutes: parseInt($('#dh_refresh_minutes').val(), 10) || 1440,
			enabled: $('#dh_map_enabled').prop('checked')
		};
		if(!m.smap_name) {
			return;
		}
		// The server validates the name and says why it was rejected, so there is no second
		// copy of the rule here to drift out of step
		let isNew = gDhis2MapEditId < 0;
		addHourglass();
		$.ajax({
			type: isNew ? 'POST' : 'PUT',
			url: '/surveyKPI/dhis2/maps' + (isNew ? '' : '/' + gDhis2MapEditId),
			contentType: 'application/json',
			data: JSON.stringify(m),
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					window.bsModalHide('#dhis2MapEditPopup');
					getDhis2Maps();
				}
			},
			error: function(xhr) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					alert(localise.set["msg_err_save"] + " " + xhr.responseText);
				}
			}
		});
	}

	function delete_dhis2_map(id) {
		addHourglass();
		$.ajax({
			type: 'DELETE',
			url: '/surveyKPI/dhis2/maps/' + id,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					getDhis2Maps();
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
	function sync_dhis2_map(id) {
		$('#dh_sync_msg').hide();
		addHourglass();
		$.ajax({
			type: 'POST',
			url: '/surveyKPI/dhis2/maps/' + id + '/sync',
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					var count = '';
					try {
						var result = (typeof data === 'object') ? data : JSON.parse(data);
						count = ' ' + result.count + ' ' + localise.set["c_records"];
					} catch(e) {}
					$('#dh_sync_msg')
						.removeClass('alert-danger').addClass('alert-success')
						.text(localise.set["c_success"] + count)
						.show();
					getDhis2Maps();
				}
			},
			error: function(xhr) {
				removeHourglass();
				if(handleLogout(xhr.responseText)) {
					$('#dh_sync_msg')
						.removeClass('alert-success').addClass('alert-danger')
						.text(xhr.responseText || localise.set["msg_err_sp_sync"])
						.show();
					getDhis2Maps();		// The failure is recorded against the resource
				}
			}
		});
	}

	// -------------------------------------------------------------------------
	// SharePoint list mappings
	// -------------------------------------------------------------------------

	let gSpListMaps = [];
	let gSpListEditId = -1;

	function getSpListMaps() {
		addHourglass();
		$.ajax({
			url: '/surveyKPI/sharepoint/listmaps',
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					gSpListMaps = data;
					updateSpListTable(data);
				}
			},
			error: function(xhr) {
				removeHourglass();
				if(xhr.readyState !== 0 && xhr.status !== 0) {
					console.log("Error getting SharePoint list maps: " + xhr.responseText);
				}
			}
		});
	}

	function updateSpListTable(data) {
		let h = [], idx = -1;
		for(let i = 0; i < data.length; i++) {
			let m = data[i];
			h[++idx] = '<tr>';
			h[++idx] = '<td>' + htmlEncode(m.smap_name) + '</td>';
			h[++idx] = '<td>' + htmlEncode(m.list_title) + '</td>';
			h[++idx] = '<td>' + htmlEncode(String(m.refresh_minutes)) + '</td>';
			h[++idx] = '<td>' + (m.last_sync ? htmlEncode(m.last_sync) : '-') + '</td>';
			h[++idx] = '<td>' + (m.enabled ? '<i class="fas fa-check text-success"></i>' : '') + '</td>';
			h[++idx] = '<td class="text-nowrap">';
			h[++idx] = '<button type="button" data-idx="' + i + '" class="btn btn-info btn-sm mx-1 sp_edit_map"><i class="far fa-edit"></i></button>';
			h[++idx] = '<button type="button" data-idx="' + i + '" class="btn btn-secondary btn-sm mx-1 sp_headers_btn" title="Show fields"><i class="fas fa-list"></i></button>';
			h[++idx] = '<button type="button" data-idx="' + i + '" class="btn btn-primary btn-sm mx-1 sp_sync_map" title="' + localise.set["u_sp_sync_now"] + '"><i class="fas fa-sync-alt"></i></button>';
			h[++idx] = '<button type="button" data-idx="' + i + '" class="btn btn-danger btn-sm mx-1 sp_del_map"><i class="fas fa-trash-alt"></i></button>';
			h[++idx] = '</td>';
			h[++idx] = '</tr>';
		}
		$('#sp_list_body').html(h.join(''));

		$('.sp_edit_map').click(function() {
			edit_sp_list($(this).data('idx'));
			window.bsModalShow('#spListEditPopup');
		});
		$('.sp_sync_map').click(function() {
			sync_sp_list(gSpListMaps[$(this).data('idx')].id);
		});
		$('.sp_del_map').click(function() {
			delete_sp_list(gSpListMaps[$(this).data('idx')].id);
		});
		$('.sp_headers_btn').click(function() {
			show_sp_headers(gSpListMaps[$(this).data('idx')].list_title);
		});
	}

	function show_sp_headers(listTitle) {
		addHourglass();
		$.ajax({
			url: '/surveyKPI/server/sharepoint/lists/' + encodeURIComponent(listTitle) + '/fields',
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				let h = [], idx = -1;
				(data || []).forEach(function(f) {
					h[++idx] = '<tr><td>' + htmlEncode(f.displayName) + '</td><td><code>' + htmlEncode(f.internalName) + '</code></td></tr>';
				});
				$('#sp_headers_list').html(h.join(''));
				$('#sp_headers_title').text(listTitle);
				window.bsModalShow('#spListHeadersPopup');
			},
			error: function(xhr) {
				removeHourglass();
				console.log("Error loading SharePoint fields: " + xhr.responseText);
			}
		});
	}

	function loadSpListTitles(selectedTitle, callback) {
		$.ajax({
			url: '/surveyKPI/sharepoint/lists',
			type: 'GET',
			dataType: 'json',
			success: function(data) {
				if(handleLogout(data)) {
					let $sel = $('#sp_list_title').empty();
					$sel.append($('<option>').val('').text('-- select --'));
					(data || []).forEach(function(title) {
						$sel.append($('<option>').val(title).text(title));
					});
					if(selectedTitle) $sel.val(selectedTitle);
					if(callback) callback();
				}
			},
			error: function(xhr) {
				if(xhr.readyState !== 0 && xhr.status !== 0 && xhr.status !== 401) {
					console.log("Error loading SharePoint lists: " + xhr.responseText);
				}
				if(callback) callback();
			}
		});
	}

	function edit_sp_list(idx) {
		document.getElementById('spListEditForm').reset();
		let selectedTitle;
		if(typeof idx !== 'undefined') {
			let m = gSpListMaps[idx];
			$('#sp_smap_name').val(m.smap_name);
			$('#sp_refresh_minutes').val(m.refresh_minutes);
			$('#sp_enabled').prop('checked', m.enabled);
			gSpListEditId = m.id;
			selectedTitle = m.list_title;
		} else {
			$('#sp_refresh_minutes').val(60);
			$('#sp_enabled').prop('checked', true);
			gSpListEditId = -1;
		}
		loadSpListTitles(selectedTitle);
	}

	function saveSpList() {
		let m = {
			id: gSpListEditId,
			smap_name: $('#sp_smap_name').val().trim(),
			list_title: $('#sp_list_title').val().trim(),
			refresh_minutes: parseInt($('#sp_refresh_minutes').val(), 10) || 60,
			enabled: $('#sp_enabled').prop('checked')
		};
		if(!m.smap_name || !m.list_title) {
			return;
		}
		if(m.smap_name.includes(' ')) {
			alert('Smap name must not contain spaces');
			return;
		}
		let isNew = gSpListEditId < 0;
		addHourglass();
		$.ajax({
			type: isNew ? 'POST' : 'PUT',
			url: '/surveyKPI/sharepoint/listmaps' + (isNew ? '' : '/' + gSpListEditId),
			contentType: 'application/json',
			data: JSON.stringify(m),
			success: function(data) {
				removeHourglass();
				if(handleLogout(data)) {
					window.bsModalHide('#spListEditPopup');
					getSpListMaps();
				}
			},
			error: function(xhr) {
				removeHourglass();
				alert(localise.set["msg_err_save"] + " " + xhr.responseText);
			}
		});
	}

	function delete_sp_list(id) {
		addHourglass();
		$.ajax({
			type: 'DELETE',
			url: '/surveyKPI/sharepoint/listmaps/' + id,
			success: function() {
				removeHourglass();
				getSpListMaps();
			},
			error: function(xhr) {
				removeHourglass();
				alert(localise.set["msg_err_del"] + " " + xhr.responseText);
			}
		});
	}

	function sync_sp_list(id) {
		$('#sp_sync_msg').hide();
		addHourglass();
		$.ajax({
			type: 'POST',
			url: '/surveyKPI/sharepoint/listmaps/' + id + '/sync',
			success: function(data) {
				removeHourglass();
				var count = '';
				try {
					var result = (typeof data === 'object') ? data : JSON.parse(data);
					count = ' ' + result.count + ' ' + localise.set["c_records"];
				} catch(e) {}
				$('#sp_sync_msg')
					.removeClass('alert-danger').addClass('alert-success')
					.text(localise.set["c_success"] + count)
					.show();
				getSpListMaps();
			},
			error: function(xhr) {
				removeHourglass();
				$('#sp_sync_msg')
					.removeClass('alert-success').addClass('alert-danger')
					.text(xhr.responseText || localise.set["msg_err_sp_sync"])
					.show();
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
